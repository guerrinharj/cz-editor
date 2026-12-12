import { currentSoundRequest } from "../cz101/codec";
import { Scheduler } from "./scheduler";
export class Transport {
  output?: MIDIOutput;
  channel = 0;
  hold = false;
  retrigger = false;
  voiceLimit = () => 8;
  notes = new Map<number, Set<string>>();
  private until = 0;
  constructor(
    private report: (msg: string) => void,
    private activity: (notes: number[]) => void,
  ) {}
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
  on(n: number, id: string, velocity = 100) {
    const held = this.notes.get(n);
    if (held) {
      if (id !== "seq" && this.hold && held.has("latched"))
        this.off(n, "latched");
      else {
        held.add(id);
      }
      return;
    }
    while (this.notes.size >= this.voiceLimit()) {
      const oldest = this.notes.keys().next().value;
      if (oldest === undefined) break;
      this.off(oldest, "", true);
    }
    if (Number.isFinite(this.send([144 + this.channel, n, velocity]))) {
      this.notes.set(n, new Set([id]));
      this.activity([...this.notes.keys()]);
    }
  }
  off(n: number, id: string, force = false) {
    const held = this.notes.get(n);
    if (!held) return;
    if (!force && !held.has(id)) return;
    held.delete(id);
    if (
      !force &&
      this.hold &&
      id !== "seq" &&
      id !== "latched" &&
      id !== "test"
    )
      held.add("latched");
    if (!force && held.size) return;
    this.send([128 + this.channel, n, 0]);
    this.notes.delete(n);
    this.activity([...this.notes.keys()]);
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
