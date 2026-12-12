import { Notes } from "../audio/notes";
import { currentSoundRequest } from "../cz101/codec";
import { Scheduler } from "./scheduler";
export class Transport extends Notes {
  output?: MIDIOutput;
  channel = 0;

  retrigger = false;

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
      const notes = this.retrigger ? [...this.notes.keys()] : [];
      for (const n of notes) this.send([128 + this.channel, n, 0]);
      const t = this.send([...data], 20);
      for (const n of notes) this.send([144 + this.channel, n, 100]);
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
  route(output: MIDIOutput | undefined, ch: number) {
    this.scheduler.cancel(true);
    this.panic();
    this.output = output;
    this.channel = ch;
  }
  requestSound() {
    this.scheduler.cancel(true);
    return Number.isFinite(this.send(currentSoundRequest()));
  }
  protected start(n: number, v: number) {
    return Number.isFinite(this.send([144 + this.channel, n, v]));
  }
  protected end(n: number) {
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
