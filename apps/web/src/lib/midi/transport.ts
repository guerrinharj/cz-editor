import type { MidiOutput } from "@cz/platform/services";
import { Notes } from "@cz/synthesis/notes";
import { sysex } from "./sysex";
import { Scheduler } from "./scheduler";
export type MotionMode = "Classic" | "Staggered" | "Seamless";
export class Transport extends Notes {
  output?: MidiOutput;
  channel = 0;

  retrigger = false;
  mode: MotionMode = "Classic";
  coverGap?: (ms: number) => boolean;
  resetBridge?: () => void;
  private velocities = new Map<number, number>();
  private stagger?: ReturnType<typeof setTimeout>;
  private rotation = 0;
  cancelTransitions() {
    clearTimeout(this.stagger);
    this.resetBridge?.();
  }
  private staggerNotes(notes: number[]) {
    const offset = this.rotation++ % notes.length;
    const held = notes.map((n) => this.notes.get(n));
    let i = 0;
    const renew = () => {
      if (!this.retrigger || this.mode !== "Staggered") return;
      const index = (offset + i++) % notes.length,
        n = notes[index];
      if (held[index] === this.notes.get(n)) {
        this.send([128 + this.channel, n, 0]);
        this.send([144 + this.channel, n, this.velocities.get(n) ?? 100]);
      }
      if (i < notes.length) this.stagger = setTimeout(renew, 14);
    };
    this.stagger = setTimeout(
      renew,
      Math.max(0, this.until - performance.now()),
    );
  }

  private until = 0;
  constructor(
    private report: (msg: string) => void,
    activity: (notes: number[]) => void,
  ) {
    super(activity);
  }
  scheduler = new Scheduler(
    () => this.until,
    (data) => {
      clearTimeout(this.stagger);
      const notes = this.retrigger ? [...this.notes.keys()] : [];
      if (notes.length && this.mode === "Staggered") {
        const t = this.send([...data], 20);
        if (Number.isFinite(t)) this.staggerNotes(notes);
        return t;
      }
      if (notes.length && this.mode === "Seamless") {
        const ms =
          Math.max(0, this.until - performance.now()) +
          (data.length + 6 * notes.length) * 0.32 +
          20;
        if (!this.coverGap?.(ms)) return this.send([...data], 20);
      }
      for (const n of notes) this.send([128 + this.channel, n, 0]);
      const t = this.send([...data], 20);
      for (const n of notes)
        this.send([
          144 + this.channel,
          n,
          this.mode === "Classic" ? 100 : (this.velocities.get(n) ?? 100),
        ]);
      return t;
    },
  );
  private send(data: number[], guard = 0) {
    try {
      if (!this.output || this.output.state === "disconnected")
        throw Error("MIDI OUT offline");
      const t = Math.max(performance.now(), this.until);
      this.output.send(data, t);
      this.until = t + data.length * 0.32 + guard;
      this.report("TX " + hex(data));
      return t;
    } catch (e) {
      this.report("Error " + String(e));
      return NaN;
    }
  }
  route(output: MidiOutput | undefined, ch: number) {
    this.scheduler.cancel(true);
    this.panic();
    this.output = output;
    this.channel = ch;
  }
  requestSound() {
    this.scheduler.cancel(true);
    return Number.isFinite(this.send(sysex.request()));
  }
  protected start(n: number, v: number) {
    const sent = Number.isFinite(this.send([144 + this.channel, n, v]));
    if (sent) this.velocities.set(n, v);
    return sent;
  }
  protected end(n: number) {
    this.velocities.delete(n);
    this.scheduler.released();
    this.send([128 + this.channel, n, 0]);
  }
  sustain(down: boolean) {
    if (this.output) this.send([176 + this.channel, 64, down ? 127 : 0]);
  }
  bend(v: number) {
    this.send([224 + this.channel, v & 127, v >> 7]);
  }
  panic() {
    this.cancelTransitions();
    for (const n of this.notes.keys()) this.off(n, "", true);
    if (this.output) {
      this.send([176 + this.channel, 123, 0]);
      this.bend(8192);
    }
  }
}
export function hex(data: ArrayLike<number>) {
  return Array.from(data, (x) => x.toString(16).padStart(2, "0"))
    .join(" ")
    .toUpperCase();
}
