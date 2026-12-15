import { create } from "zustand";
import type { Patch } from "@cz/cz-core/model";

type Apply = (patch: Patch, value: number) => void;
type Lane = { apply: Apply; points: Map<number, number> };
export const useMotion = create(() => ({
  recording: false,
  tracks: [] as string[],
}));
const slots = 16;

// Subdivide each sequencer step so tempo changes keep gestures in sync.
export class Motion {
  private lanes = new Map<string, Lane>();
  private touched = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;
  private start = 0;
  private duration = 1;
  private step = -1;
  private values = new Map<string, number>();
  constructor(private render: () => void) {}
  arm(on: boolean) {
    this.touched.clear();
    useMotion.setState({ recording: on });
  }
  private publish() {
    useMotion.setState({ tracks: [...this.lanes.keys()] });
  }
  clear(id?: string) {
    if (id !== undefined) {
      this.lanes.delete(id);
      this.values.delete(id);
      this.touched.delete(id);
    } else {
      this.lanes.clear();
      this.values.clear();
      this.touched.clear();
    }
    this.publish();
    this.render();
  }
  capture(id: string, value: number, apply: Apply) {
    if (this.step < 0 || !useMotion.getState().recording) return false;
    if (!this.touched.has(id)) {
      this.touched.add(id);
      this.lanes.set(id, { apply, points: new Map() });
      this.publish();
    }
    const position =
      this.step * slots +
      Math.min(
        slots - 1,
        Math.max(
          0,
          Math.floor(
            ((performance.now() - this.start) * slots) / this.duration,
          ),
        ),
      );
    this.lanes.get(id)!.points.set(position, value);
    this.values.set(id, value);
    this.render();
    return true;
  }
  patch(base: Patch) {
    if (!this.values.size) return;
    const result = structuredClone(base);
    for (const [id, lane] of this.lanes) {
      const value = this.values.get(id);
      if (value !== undefined) lane.apply(result, value);
    }
    return result;
  }
  stop() {
    clearTimeout(this.timer);
    this.step = -1;
    this.arm(false);
    if (this.values.size) {
      this.values.clear();
      this.render();
    }
  }
  tick(step: number, start: number, ms: number) {
    clearTimeout(this.timer);
    this.start = start;
    this.step = step;
    this.duration = ms;
    const reset = step === 0 && this.values.size > 0;
    if (step === 0) this.values.clear();
    if (!this.lanes.size) return;
    const advance = (slot: number) => {
      let changed = reset && slot === 0;
      for (const [id, lane] of this.lanes) {
        const value = lane.points.get(step * slots + slot);
        if (value !== undefined && value !== this.values.get(id)) {
          this.values.set(id, value);
          changed = true;
        }
      }
      if (changed) this.render();
      for (let next = slot + 1; next < slots; next++) {
        for (const lane of this.lanes.values()) {
          if (lane.points.has(step * slots + next)) {
            this.timer = setTimeout(
              () => advance(next),
              Math.max(0, start + (ms * next) / slots - performance.now()),
            );
            return;
          }
        }
      }
    };
    advance(0);
  }
}
