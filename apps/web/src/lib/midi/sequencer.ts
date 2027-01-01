import type { TempoSync } from "@cz/platform/services";
import { milliseconds } from "@cz/tempo-sync/clock";
import { create } from "zustand";
import type { Motion } from "./motion";
import type { Transport } from "./transport";
export type Step = {
  notes: number[];
  tie: boolean;
  velocity: number;
  gate: number;
};
export const empty = (): Step => ({
  notes: [],
  tie: false,
  velocity: 100,
  gate: 75,
});
export const useSeq = create(() => ({
  steps: Array.from({ length: 32 }, empty),
  length: 16,
  bpm: 110,
  division: 4,
  cursor: 0,
  head: -1,
  enabled: false,
  record: false,
  transpose: 0,
  liveTranspose: false,
}));
const state = useSeq.getState,
  set = useSeq.setState;
export function write(step: Step, advance = false) {
  const { steps, cursor, length } = state();
  set({
    steps: steps.map((s, i) => (i === cursor ? step : s)),
    cursor: advance ? (cursor + 1) % length : cursor,
  });
}
export class Sequencer {
  nativePlayback = false;
  private keys = new Map<string, number>();
  private chord = new Set<number>();
  private velocity = 0;
  private sounding: number[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private gate?: ReturnType<typeof setTimeout>;
  private deadline = 0;
  constructor(
    private wire: Pick<Transport, "on" | "off"> & { readonly output: unknown },
    private motion?: Motion,
    private tempo?: TempoSync,
  ) {}
  input(note: number, velocity: number, id: string) {
    const s = state();
    if (s.liveTranspose && s.head >= 0 && velocity) {
      set({ transpose: note - 60 });
      return;
    }
    if (!s.record) return;
    if (velocity) {
      this.keys.set(id, note);
      this.chord.add(note);
      this.velocity = Math.max(this.velocity, velocity);
    } else if (this.keys.delete(id) && !this.keys.size) {
      write(
        {
          ...empty(),
          notes: [...this.chord].sort((a, b) => a - b),
          velocity: this.velocity,
        },
        true,
      );
      this.resetKeys();
    }
  }
  resetKeys() {
    this.keys.clear();
    this.chord.clear();
    this.velocity = 0;
  }
  private release() {
    clearTimeout(this.gate);
    for (const n of this.sounding) this.wire.off(n, "seq");
    this.sounding = [];
  }
  stop() {
    clearTimeout(this.timer);
    this.release();
    this.resetKeys();
    set({ head: -1, record: false, enabled: false });
    this.motion?.stop();
  }
  record() {
    const armed = state().record;
    this.stop();
    set({ record: !armed });
  }
  play() {
    this.stop();
    if (!this.wire.output) return;
    if (this.nativePlayback) {
      set({ enabled: true });
      return;
    }
    this.deadline = performance.now();
    this.tick();
  }
  private tick() {
    const s = state(),
      i = (s.head + 1) % s.length,
      step = s.steps[i],
      ms = milliseconds(1, this.tempo?.bpm() ?? s.bpm) / s.division;
    set({ head: i });
    this.motion?.tick(i, this.deadline, ms);
    if (!step.tie) {
      this.release();
      this.sounding = step.notes
        .map((n) => n + s.transpose)
        .filter((n) => n >= 0 && n <= 127);
      for (const n of this.sounding) this.wire.on(n, "seq", step.velocity);
    }
    if (!s.steps[(i + 1) % s.length].tie)
      this.gate = setTimeout(() => this.release(), (ms * step.gate) / 100);
    this.deadline += ms;
    if (this.deadline <= performance.now())
      this.deadline = performance.now() + ms;
    this.timer = setTimeout(
      () => this.tick(),
      this.deadline - performance.now(),
    );
  }
}
