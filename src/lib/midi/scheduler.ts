// One replaceable pending frame. Output timestamps include other DIN traffic.
export class Scheduler {
  interval = 250;
  minimumInterval = 0;
  private vibrato = false;
  private settleUntil = 0;
  private releaseUntil = 0;
  released() {
    // A MIDI Note Off can precede the audible end of the DCA release.
    this.releaseUntil = this.now() + 500;
  }
  playing = () => false;
  onVibratoPending: (pending: boolean) => void = () => {};

  private last = -Infinity;
  private sent = "";
  private pending?: Uint8Array;
  private timer?: ReturnType<typeof setTimeout>;
  private force = false;
  constructor(
    private busyUntil: () => number,
    private transmit: (data: Uint8Array) => number,
    private now = () => performance.now(),
  ) {}
  queue(data: Uint8Array, force = false, vibrato = false) {
    if (vibrato) {
      if (!this.vibrato) this.onVibratoPending(true);
      this.vibrato = true;
      this.settleUntil = this.now() + 180;
    }
    this.pending = data;
    this.force = force || (this.force && !vibrato);
    this.schedule();
  }
  schedule() {
    clearTimeout(this.timer);
    if (!this.pending) return;
    // Every CZ tone update replaces the entire buffer. Never allow a later
    // non-vibrato edit to bypass a protected pending frame.
    const guarded = this.vibrato && !this.force;
    const gap = Math.max(
      this.minimumInterval,
      this.interval,
      guarded ? 500 : 0,
    );
    const wait =
      Math.max(
        this.last + gap,
        this.busyUntil(),
        guarded ? Math.max(this.settleUntil, this.releaseUntil) : 0,
      ) - this.now();
    if (guarded && this.playing()) {
      this.timer = setTimeout(() => this.schedule(), 50);
      return;
    }
    if (wait > 0) {
      this.timer = setTimeout(() => this.schedule(), Math.ceil(wait));
      return;
    }
    const data = this.pending,
      key = data.join(),
      force = this.force;
    this.cancel();
    if (!force && key === this.sent) return;
    const t = this.transmit(data);
    if (Number.isFinite(t)) {
      this.last = t;
      this.sent = key;
    }
  }
  cancel(reset = false) {
    clearTimeout(this.timer);
    this.pending = undefined;
    this.force = false;
    if (this.vibrato) this.onVibratoPending(false);
    this.vibrato = false;
    if (reset) this.sent = "";
  }
}
