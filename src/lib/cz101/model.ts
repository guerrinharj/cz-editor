export type Kind = "DCO" | "DCW" | "DCA";
export interface EnvelopeStage {
  rate: number;
  level: number;
}
export interface Envelope {
  r: EnvelopeStage["rate"][];
  l: EnvelopeStage["level"][];
  s: number;
  e: number;
}
export type Waveform = number;
export interface Line {
  w1: Waveform;
  w2: Waveform;
  DCAkey: number;
  DCWkey: number;
  DCO: Envelope;
  DCW: Envelope;
  DCA: Envelope;
}
export interface Detune {
  sign: number;
  detOct: number;
  detNote: number;
  fine: number;
}
export interface Vibrato {
  vwave: number;
  delay: number;
  rate: number;
  depth: number;
}
export interface Patch extends Detune, Vibrato {
  mode: number;
  mod: number;
  oct: number;
  lines: Line[];
}
export const clamp = (n: number, a = 0, b = 99) =>
    Math.min(b, Math.max(a, Math.round(Number(n) || 0))),
  seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export const WAVES = [
    "Off",
    "Sawtooth",
    "Square",
    "Pulse",
    "Double sine",
    "Saw pulse",
    "Resonance I",
    "Resonance II",
    "Resonance III",
  ],
  WC = [0, 0, 1, 2, 4, 5, 6, 6, 6],
  VIB = [8, 4, 32, 2],
  KF = {
    DCA: [0, 8, 17, 26, 36, 47, 58, 69, 82, 95],
    DCW: [0, 31, 44, 57, 70, 83, 96, 110, 146, 255],
  },
  kinds: Kind[] = ["DCO", "DCW", "DCA"],
  offsets = { DCA: 6, DCW: 23, DCO: 40 };
function makeEnv(kind: Kind) {
  const r = [99, 70, 55, 0, 0, 0, 0, 0],
    l =
      kind === "DCO"
        ? [0, 0, 0, 0, 0, 0, 0, 0]
        : kind === "DCW"
        ? [65, 40, 0, 0, 0, 0, 0, 0]
        : [99, 80, 0, 0, 0, 0, 0, 0];
  return { r, l, s: 1, e: 2 };
}
export function makePatch(type = "init") {
  const p: Patch = {
    mode: 0,
    oct: 0,
    sign: 0,
    detOct: 0,
    detNote: 0,
    fine: 0,
    vwave: 0,
    delay: 0,
    rate: 0,
    depth: 0,
    mod: 0,
    lines: seq(2).map(() => ({
      w1: 1,
      w2: 0,
      DCAkey: 0,
      DCWkey: 0,
      DCO: makeEnv("DCO"),
      DCA: makeEnv("DCA"),
      DCW: makeEnv("DCW"),
    })),
  };
  const a = p.lines[0],
    b = p.lines[1];
  const env = (r: number[], l: number[], s = 1, e = 2) => ({
    r: [...r, ...Array(8 - r.length).fill(0)],
    l: [...l, ...Array(8 - l.length).fill(0)],
    s,
    e,
  });
  if (type === "lead") {
    p.mode = 3;
    p.fine = 5;
    p.rate = 48;
    p.depth = 5;
    p.delay = 32;
    a.w1 = 1;
    b.w1 = 4;
    a.DCO = env([99, 90, 55], [8, 0, 0]);
    b.DCO = env([99, 87, 55], [11, 0, 0]);
    a.DCW = env([85, 52, 50], [40, 24, 0]);
    b.DCW = env([91, 52, 50], [30, 16, 0]);
    a.DCA = env([88, 59, 65], [99, 82, 0]);
    b.DCA = env([85, 55, 65], [78, 65, 0]);
  }
  if (type === "pad") {
    p.mode = 3;
    p.fine = 8;
    p.depth = 7;
    p.rate = 32;
    a.w1 = 4;
    b.w1 = 7;
    for (const q of p.lines) {
      q.DCW = env([37, 31, 30], [62, 34, 0]);
      q.DCA = env([30, 45, 28], [90, 76, 0]);
    }
  }
  if (type === "bass") {
    a.w1 = 2;
    p.oct = 2;
    a.DCW = env([99, 58, 77], [99, 27, 0]);
    a.DCA = env([99, 66, 80], [99, 78, 0]);
    a.DCO = env([99, 90, 80], [12, 0, 0]);
  }
  if (type === "bell") {
    p.mode = 3;
    p.detNote = 7;
    p.mod = 1;
    a.w1 = 4;
    b.w1 = 6;
    for (const q of p.lines) {
      q.DCW = env([99, 52, 35], [88, 29, 0], -1, 2);
      q.DCA = env([99, 48, 32], [99, 38, 0], -1, 2);
    }
  }
  return p;
}
export const factory = ["init", "lead", "pad", "bass", "bell"].map((t, i) => ({
  name: ["Init Tone", "Soft Jazz Lead", "Glass Pad", "PD Bass", "Digital Bell"][
    i
  ],
  patch: makePatch(t),
  category: ["Keys", "Lead", "Pad", "Bass", "Bell"][i],
}));
export function randomPatch() {
  const patch = makePatch("pad");
  patch.mode = 3;
  patch.fine = clamp(Math.random() * 15);
  for (const q of patch.lines) {
    q.w1 = 1 + Math.floor(Math.random() * 8);
    for (const k of kinds) {
      const e = q[k];
      e.e = 2 + Math.floor(Math.random() * 5);
      e.s = e.e - 1;
      for (let j = 0; j < e.e; j++) {
        e.r[j] = 45 + Math.floor(Math.random() * 55);
        e.l[j] =
          k === "DCO"
            ? Math.floor(Math.random() * 12)
            : k === "DCA"
            ? 55 + Math.floor(Math.random() * 45)
            : Math.floor(Math.random() * 100);
      }
      e.r[e.e] = 40 + Math.floor(Math.random() * 45);
      e.l[e.e] = 0;
    }
  }
  return patch;
}
