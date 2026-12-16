import { KF, type Line, type Patch, type Vibrato } from "@cz/cz-core/model";
import { curve } from "@cz/sysex/codec";
import { Oscillator, Stage } from "./phase";

// uPD933 model clock: 8.96 MHz / 2 / 112. Keep the chip timebase
// independent of the host device, including envelope and noise updates.
export const chipRate = 40000;
const taps = 32,
  phases = 256;
function reconstruction(outputRate: number) {
  const table = new Float32Array(taps * phases);
  const cutoff = Math.min(1, outputRate / chipRate);
  for (let phase = 0; phase < phases; phase++) {
    let total = 0;
    for (let i = 0; i < taps; i++) {
      const x = i - taps / 2 + phase / phases;
      const a = Math.PI * x * cutoff;
      const window =
        0.42 +
        0.5 * Math.cos((2 * Math.PI * x) / taps) +
        0.08 * Math.cos((4 * Math.PI * x) / taps);
      const coefficient = window * (a === 0 ? 1 : Math.sin(a) / a);
      table[phase * taps + i] = coefficient;
      total += coefficient;
    }
    for (let i = 0; i < taps; i++) table[phase * taps + i] /= total;
  }
  return table;
}

// Empirical fit to the direct CZ RHODES take. At release rate 32 the
// DCA falls by 136.72 register units/s and the measured slope is ~17 dB/s.
// Subtract the fitted floor so quiet tails approach zero continuously.
const gainAt = (level: number) =>
  Math.max(0, 2 ** (level / 48) - 2 ** (20 / 48));
const volume = Float32Array.from(
  { length: 512 },
  (_, i) => gainAt(i) / gainAt(508),
);
// Rate 52 produced ~5.10 Hz and delay 28 lasted ~233 ms in the same take.
const vibratoClock = 120;
const pitch = Float64Array.from(
  { length: 128 * 512 },
  (_, i) => 440 * 2 ** ((i / 512 - 69) / 12),
);
class Lane {
  osc = new Oscillator();
  amp = new Stage("DCA");
  wave = new Stage("DCW");
  pitch = new Stage("DCO");
  scale = 1;
  limit = 1023;
  reset() {
    this.osc.position = 0;
    this.amp.reset();
    this.wave.reset();
    this.pitch.reset();
  }
  update(l: Line, hz: number, n: number) {
    const oct = Math.max(0, (n - 36) / 12);
    this.scale = 2 ** ((oct * KF.DCA[l.DCAkey]) / 95);
    this.limit = 1023 * 2 ** ((-oct * KF.DCW[l.DCWkey]) / 128);
    this.amp.configure(l.DCA, hz, this.scale);
    this.wave.configure(l.DCW, hz);
    this.pitch.configure(l.DCO, hz);
  }
  release(l: Line, hz: number) {
    this.amp.release(l.DCA, hz, this.scale);
    this.wave.release(l.DCW, hz, 1);
    this.pitch.release(l.DCO, hz, 1);
  }
  gain = 0;
  dcw = 0;
  step = 0;
  advance(l: Line, hz: number, n: number) {
    this.gain = volume[this.amp.next(l.DCA, hz, this.scale) | 0];
    const frequency =
      pitch[
        Math.max(
          0,
          Math.min(65535, Math.round(n * 512 + this.pitch.next(l.DCO, hz))),
        )
      ];
    this.step = frequency / hz;
    // The instantaneous pitch also limits DCW, even with key follow off.
    const ceiling = Math.max(0, 1024 - Math.floor(this.step * 8192));
    this.dcw = Math.min(ceiling, this.limit, this.wave.next(l.DCW, hz));
  }
  sample(l: Line) {
    return this.osc.next(l, this.step, this.dcw) * this.gain;
  }
}
class Voice {
  a = new Lane();
  b = new Lane();
  note = -1;
  order = 0;
  key = false;
  released = false;
  age = 0;
  lfo = 0;
  modulation = 0;
  current = 0;
  noise = 0;
  clock = 0;
  seed = 1;
  last = 0;
  tail = 0;
  fade = 0;
  update(p: Patch, hz: number, transition = true) {
    this.a.update(p.lines[p.mode === 1 ? 1 : 0], hz, this.note);
    this.b.update(p.lines[p.mode === 3 ? 1 : 0], hz, this.note);
    if (!transition) return;
    this.tail = this.last;
    this.fade = 1;
  }
  release(p: Patch, hz: number) {
    this.released = true;
    this.a.release(p.lines[p.mode === 1 ? 1 : 0], hz);
    this.b.release(p.lines[p.mode === 3 ? 1 : 0], hz);
  }
}
export class CZ {
  voices = Array.from({ length: 8 }, () => new Voice());
  private serial = 0;
  private previous = -1;
  private pedal = false;
  private bendTarget = 0;
  private bend = 0;
  glide = 0;
  tuning = 0;
  loFi = false;
  private dacMix = 0;
  private dacOutput = 0;
  private dacCode = 0;
  private dacTicks = 0;
  private detune = 0;
  private octave = 0;
  private rate = 0;
  private targetRate = 0;
  private shape = 0;
  private readonly rateSlew: number;
  private readonly pitchSlew: number;
  private delay = 0;
  private depth = 0;
  private history = new Float32Array(taps);
  private readonly filter: Float32Array;
  private readonly hz = chipRate;
  private fraction = 0;
  private dc = 0;
  // Remove the bias of asymmetric pulses and windowed waveforms. This is a
  // software filter below the musical range, not a measured analog circuit.
  private readonly dcAlpha = 1 - Math.exp((-2 * Math.PI * 10) / chipRate);
  private cursor = 0;
  constructor(
    private outputRate: number,
    public patch: Patch,
  ) {
    this.filter = reconstruction(outputRate);
    const hz = chipRate;
    // Time constants for parameter changes, independent of render block size.
    this.rateSlew = 1 - Math.exp(-1 / (hz * 0.005));
    this.pitchSlew = 1 - Math.exp(-1 / (hz * 0.001));
    this.load(patch);
  }
  vibrato(p: Vibrato) {
    this.targetRate = (curve(p.rate, "rate") * vibratoClock) / 65536 / this.hz;
    if (!this.count()) this.rate = this.targetRate;
    this.shape = p.vwave;
    this.delay = (curve(p.delay, "delay") / vibratoClock) * this.hz;
    this.depth = p.depth ? curve(p.depth, "depth") / 64 : 0;
  }
  load(p: Patch) {
    // Phase, pitch and envelope changes are continuous. Crossfade only
    // discontinuous routing changes, so LFO edits cannot chop held notes.
    const old = this.patch;
    const transition =
      p.mode !== old.mode ||
      p.mod !== old.mod ||
      p.lines.some(
        (l, i) => l.w1 !== old.lines[i].w1 || l.w2 !== old.lines[i].w2,
      );
    this.patch = p;
    this.detune =
      (p.sign ? -1 : 1) *
      (12 * p.detOct +
        p.detNote +
        (p.fine ? p.fine + Math.floor((p.fine - 1) / 15) : 0) / 64);
    this.octave = p.oct === 1 ? 12 : p.oct === 2 ? -12 : 0;
    this.vibrato(p);
    while (this.count() > this.limit) {
      const stolen = this.oldest();
      stolen.note = -1;
      stolen.last = 0;
    }
    for (const v of this.voices)
      if (v.note >= 0) v.update(p, this.hz, transition);
  }
  get limit() {
    return this.patch.mode >= 2 ? 4 : 8;
  }
  count() {
    return this.voices.reduce((n, v) => n + Number(v.note >= 0), 0);
  }
  private oldest() {
    let best: Voice | undefined;
    for (const v of this.voices)
      if (
        v.note >= 0 &&
        (!best ||
          Number(v.key) < Number(best.key) ||
          (v.key === best.key && v.order < best.order))
      )
        best = v;
    return best!;
  }
  on(n: number) {
    const v =
      this.voices.find((v) => v.note === n) ??
      (this.count() < this.limit
        ? this.voices.find((v) => v.note < 0)!
        : this.oldest());
    v.current = this.glide && this.previous >= 0 ? this.previous : n;
    v.note = this.previous = n;
    v.order = ++this.serial;
    v.seed = 12345 + v.order;
    v.key = true;
    v.released = false;
    v.age = v.lfo = v.modulation = v.clock = v.noise = 0;
    // Start delayed triangle vibrato at the upward zero crossing.
    if (this.shape === 0 && this.delay > 0)
      v.lfo = (1.25 - ((this.delay * this.rate) % 1)) % 1;
    v.a.reset();
    v.b.reset();
    v.update(this.patch, this.hz);
  }
  off(n: number) {
    for (const v of this.voices)
      if (v.note === n && v.key) {
        v.key = false;
        if (!this.pedal) v.release(this.patch, this.hz);
      }
  }
  sustain(down: boolean) {
    this.pedal = down;
    if (!down)
      for (const v of this.voices)
        if (v.note >= 0 && !v.key && !v.released)
          v.release(this.patch, this.hz);
  }
  pitchBend(x: number) {
    this.bendTarget = (x - 8192) / 4096;
  }
  panic() {
    this.previous = -1;
    this.pedal = false;
    this.bendTarget = this.bend = 0;
    for (const v of this.voices) {
      v.note = -1;
      v.last = 0;
    }
    this.history.fill(0);
    this.dacOutput = this.dacCode = this.dacTicks = 0;
    this.dacMix = Number(this.loFi);
    this.dc = 0;
    this.fraction = 0;
  }
  // Creative DAC coloration at the chip clock. Blend over 5 ms, so a
  // held voice keeps its phase and the dry path returns to exact bypass.
  private convert(dry: number) {
    if (!this.loFi && this.dacMix === 0) return dry;
    const step = 1 / (0.005 * chipRate);
    this.dacMix = this.loFi
      ? Math.min(1, this.dacMix + step)
      : Math.max(0, this.dacMix - step);
    // Hold coarse levels for four chip ticks. A little dry signal keeps
    // quiet releases audible below the smallest quantization step.
    if (this.dacMix === 0) {
      this.dacOutput = this.dacCode = this.dacTicks = 0;
      return dry;
    }
    if (this.dacTicks === 0) this.dacCode = Math.round(dry * 10) / 10;
    this.dacTicks = (this.dacTicks + 1) % 4;
    this.dacOutput += 0.48 * (this.dacCode - this.dacOutput);
    if (Math.abs(this.dacOutput) < 1e-12) this.dacOutput = 0;
    return dry + 0.88 * this.dacMix * (this.dacOutput - dry);
  }
  render(out: Float32Array) {
    const p = this.patch,
      hz = this.hz,
      dual = p.mode >= 2,
      a = p.lines[p.mode === 1 ? 1 : 0],
      b = p.lines[p.mode === 3 ? 1 : 0];
    const slide = this.glide ? 12 / (this.glide * hz) : 128;
    for (let i = 0; i < out.length; i++) {
      this.fraction += chipRate;
      while (this.fraction >= this.outputRate) {
        this.fraction -= this.outputRate;
        this.rate += (this.targetRate - this.rate) * this.rateSlew;
        this.bend += (this.bendTarget - this.bend) * Math.min(1, 1000 / hz);
        let sum = 0;
        for (let j = 0; j < 8; j++) {
          const v = this.voices[j];
          if (v.note < 0) continue;
          v.current += Math.min(slide, Math.max(-slide, v.note - v.current));
          const x = v.lfo,
            lfo =
              this.shape === 0
                ? 1 - 4 * Math.abs(x - 0.5)
                : this.shape === 1
                  ? 2 * x - 1
                  : this.shape === 2
                    ? 1 - 2 * x
                    : x < 0.5
                      ? 1
                      : -1;
          v.lfo = (x + this.rate) % 1;
          const amount =
            lfo *
            this.depth *
            Math.max(0, Math.min(1, ((v.age++ - this.delay) * 100) / hz));
          // Slew the pitch offset, never the oscillator signal or its phase.
          v.modulation += (amount - v.modulation) * this.pitchSlew;
          if (amount === 0 && Math.abs(v.modulation) < 1e-8) v.modulation = 0;
          const n =
            v.current + this.tuning + this.octave + this.bend + v.modulation;
          v.a.advance(a, hz, n);
          if (dual) {
            if (p.mod === 2 && (v.clock -= 5000) <= 0) {
              v.clock += hz;
              v.seed = (Math.imul(v.seed, 1664525) + 1013904223) | 0;
              v.noise = v.seed < 0 ? 32 : 0;
            }
            v.b.advance(b, hz, n + this.detune + (p.mod === 2 ? v.noise : 0));
          }
          const y = v.a.sample(a),
            z = dual ? v.b.sample(b) : 0;
          const mixed = dual && p.mod === 1 ? y + y * z : y + z;
          v.last = mixed + (v.tail - mixed) * v.fade;
          sum += v.last;
          v.fade = Math.max(0, v.fade - 500 / hz);
          if (v.a.amp.done && (!dual || v.b.amp.done) && !v.fade) {
            v.note = -1;
            v.last = 0;
          }
        }
        this.cursor = (this.cursor + 1) & (taps - 1);
        this.dc += this.dcAlpha * (sum - this.dc);
        this.history[this.cursor] = this.convert(sum - this.dc);
      }
      const offset =
        Math.floor((phases * this.fraction) / this.outputRate) * taps;
      let sample = 0;
      for (let j = 0; j < taps; j++)
        sample +=
          this.history[(this.cursor - j) & (taps - 1)] *
          this.filter[offset + j];
      out[i] = sample * 0.115;
    }
  }
}
