import type { Envelope, Kind, Line } from "../cz101/model";

// Unipolar 12-bit table. Apply the resonance window before centering.
const table = Float32Array.from(
  { length: 2048 },
  (_, i) =>
    Math.floor(2047.5 * (1 - Math.cos((2 * Math.PI * i) / 2047))) / 2047.5,
);
export function pd(w: number, x: number, d: number) {
  const pivot = (1024 - Math.min(1023, d | 0)) / 2048;
  let phase = x,
    window = 1;
  switch (w) {
    case 1:
      phase = x < pivot ? x / (2 * pivot) : 0.5 + (x - pivot) / (2 - 2 * pivot);
      break;
    case 2: {
      const half = x < 0.5 ? 0 : 0.5;
      phase = half + Math.min(1023 / 2048, (x - half) / (2 * pivot));
      break;
    }
    case 3:
      phase = Math.min(2047 / 2048, x / (2 * pivot));
      break;
    case 4:
      phase = x < pivot ? x / pivot : (x - pivot) / (1 - pivot);
      break;
    case 5:
      if (x >= 0.5)
        phase = Math.min(2047 / 2048, 0.5 + (x - 0.5) / (2 * pivot));
      break;
    default:
      phase = x * (1 + Math.floor(d) / 64);
      window =
        w === 6
          ? 1 - x
          : w === 7
            ? 1 - Math.abs(2 * x - 1)
            : Math.min(1, 2 - 2 * x);
  }
  return table[(phase * 2048) & 2047] * window - 1;
}
export class Oscillator {
  position = 0;
  next(line: Line, step: number, dcw: number) {
    const wave = this.position >= 1 && line.w2 ? line.w2 : line.w1;
    const y = pd(wave, this.position % 1, dcw);
    this.position = (this.position + step) % 2;
    return y;
  }
}
// Levels expressed in chip register units, before pitch/volume lookup.
export function target(k: Kind, l: number) {
  if (k === "DCA") return l ? (l + 28) * 4 : 0;
  if (k === "DCW") return Math.floor((l * 127) / 99) * 8;
  return l < 64 ? l * 32 : (l - 60) * 1024;
}
export function speed(k: Kind, r: number) {
  const code =
    Math.floor((r * (k === "DCO" ? 127 : 119)) / 99) + (k === "DCW" ? 8 : 0);
  return (
    ((8 + (code % 8)) * 2 ** (code >> 3) * 40000) / (k === "DCO" ? 2048 : 65536)
  );
}
export class Stage {
  value = 0;
  index = 0;
  held = true;
  done = false;
  private waiting = false;
  private goal = 0;
  private increment = 0;
  constructor(private kind: Kind) {}
  reset() {
    this.value = this.index = 0;
    this.held = true;
    this.done = this.waiting = false;
  }
  configure(env: Envelope, hz: number, scale = 1) {
    if (this.waiting && env.s >= 0) this.index = env.s;
    this.index = Math.min(this.index, env.e);
    this.goal = target(this.kind, this.index === env.e ? 0 : env.l[this.index]);
    this.increment = (speed(this.kind, env.r[this.index]) * scale) / hz;
    if (this.waiting && this.value !== this.goal) {
      // Sustain edits track the new value even at a slow decay rate.
      this.increment = Math.max(
        this.increment,
        (Math.abs(this.value - this.goal) * 200) / hz,
      );
    }
    this.waiting = this.waiting && this.index === env.s && this.index < env.e;
  }
  release(env: Envelope, hz: number, scale: number) {
    this.held = this.waiting = false;
    if (env.s >= 0 && this.index <= env.s) {
      this.index = env.s + 1;
      this.configure(env, hz, scale);
    }
  }
  next(env: Envelope, hz: number, scale = 1) {
    if (this.done) return 0;
    const diff = this.goal - this.value;
    if (Math.abs(diff) > this.increment)
      this.value += diff > 0 ? this.increment : -this.increment;
    else {
      this.value = this.goal;
      if (this.index === env.e) this.done = true;
      else if (this.held && this.index === env.s) this.waiting = true;
      else {
        this.index++;
        this.configure(env, hz, scale);
      }
    }
    return this.value;
  }
}
