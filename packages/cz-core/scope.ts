import type { Patch, Envelope, Line } from "./model";
import { sampleWave } from "./waveform";
import { visualDuration } from "./analog";

// A relative note timeline, including a hold before the release stages.
// These are drawing coordinates, not calibrated hardware timings.
function contour(env: Envelope) {
  const points = [[0, 0]];
  let time = 0,
    prev = 0;
  for (let i = 0; i <= env.e; i++) {
    const level = env.l[i];
    time += visualDuration(99 - env.r[i], level - prev);
    points.push([time, level / 99]);
    if (i === env.s) {
      time += 70;
      points.push([time, level / 99]);
    }
    prev = level;
  }
  let j = 1;
  return (x: number) => {
    const t = x * time;
    while (j < points.length - 1 && t > points[j][0]) j++;
    const [start, a] = points[j - 1],
      [end, b] = points[j];
    return a + ((b - a) * (t - start)) / (end - start);
  };
}
function oscillator(q: Line) {
  const pitch = contour(q.DCO),
    color = contour(q.DCW),
    amp = contour(q.DCA);
  let phase = 0;
  return (x: number, increment: number) => {
    const f = phase % 1,
      shape = q.w2 && Math.floor(phase) % 2 ? q.w2 : q.w1;
    const sine = Math.sin(f * 2 * Math.PI);
    const y = sine + (sampleWave(shape, f) - sine) * color(x);
    phase += increment * 2 ** pitch(x);
    return amp(x) * y;
  };
}
function lfo(wave: number, t: number) {
  const x = t % 1;
  switch (wave) {
    case 0:
      return 1 - 4 * Math.abs(x - 0.5);
    case 1:
      return 2 * x - 1;
    case 2:
      return 1 - 2 * x;
    default:
      return x < 0.5 ? 1 : -1;
  }
}
export function scopePath(p: Patch) {
  const first = oscillator(p.lines[0]),
    second = oscillator(p.lines[p.mode === 2 ? 0 : 1]);
  const detune =
    2 ** ((p.sign ? -1 : 1) * (p.detOct + (p.detNote + p.fine / 60) / 12));
  const count = 960,
    step = (10 * [1, 2, 0.5][p.oct]) / count;
  const path = [];
  let seed = 41;
  for (let i = 0; i <= count; i++) {
    const x = i / count,
      t = x - (0.65 * p.delay) / 99;
    const vibrato =
      t < 0 ? 0 : (lfo(p.vwave, t * (1 + p.rate / 10)) * p.depth) / 99;
    const delta = step * 2 ** (0.55 * vibrato);
    const a = first(x, delta),
      b = second(x, delta * (p.mode === 1 ? 1 : detune));
    const dual = p.mode >= 2;
    let y = p.mode === 1 ? b : dual ? (a + b) / 2 : a;
    if (dual && p.mod === 1) y = a * b;
    if (p.mod === 2) {
      seed = (seed * 16807) % 2147483647;
      y *= seed / 1073741824 - 1;
    }
    path.push((i ? "L" : "M") + i + " " + (50 - 46 * y).toFixed(2));
  }
  return path.join("");
}
