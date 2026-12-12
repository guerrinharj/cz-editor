// One replaceable pending frame. Output timestamps include other DIN traffic.
export class Scheduler {
  interval = 250;
  private last = -Infinity;
  private sent = "";
  private pending?: Uint8Array;
  private timer?: ReturnType<typeof setTimeout>;
  private force = false;
  constructor(
    private busyUntil: () => number,
    private transmit: (data: Uint8Array) => number,
    private now = () => performance.now()
  ) {}
  queue(data: Uint8Array, force = false) {
    this.pending = data;
    this.force ||= force;
    this.schedule();
  }
  schedule() {
    clearTimeout(this.timer);
    if (!this.pending) return;
    const wait =
      Math.max(this.last + this.interval, this.busyUntil()) - this.now();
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
    if (reset) this.sent = "";
  }
}
