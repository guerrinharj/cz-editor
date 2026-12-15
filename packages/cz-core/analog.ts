import { type Kind, type Envelope, clamp } from "./model";
export interface Analog {
  a: number;
  d: number;
  s: number;
  r: number;
  cut: number;
  amount: number;
  peak: number;
}
const timeFromRate = (r: number) => 99 - clamp(r),
  rateFromTime = (t: number) => 99 - clamp(t);
export function analogParams(e: Envelope, k: Kind): Analog | null {
  if (
    (k === "DCA" || k === "DCO") &&
    e.e === 2 &&
    e.s === 1 &&
    e.l[0] >= e.l[1]
  )
    return {
      cut: 0,
      amount: 0,
      peak: e.l[0],
      a: timeFromRate(e.r[0]),
      d: timeFromRate(e.r[1]),
      s: e.l[1],
      r: timeFromRate(e.r[2]),
    };
  if (k === "DCW" && e.e === 2 && e.s === 1 && e.l[0] >= e.l[1])
    return {
      peak: 0,
      cut: 0,
      amount: e.l[0],
      a: timeFromRate(e.r[0]),
      d: timeFromRate(e.r[1]),
      s: e.l[1],
      r: timeFromRate(e.r[2]),
    };
  if (
    k === "DCW" &&
    e.e === 4 &&
    e.s === 2 &&
    e.r[0] === 99 &&
    e.r[4] === 0 &&
    e.l[0] === e.l[3] &&
    e.l[1] >= e.l[2] &&
    e.l[2] >= e.l[0]
  )
    return {
      peak: 0,
      cut: e.l[0],
      amount: e.l[1] - e.l[0],
      a: timeFromRate(e.r[1]),
      d: timeFromRate(e.r[2]),
      s: e.l[2] - e.l[0],
      r: timeFromRate(e.r[3]),
    };
  return null;
}
function normalizeAnalog(p: Analog, k: Kind) {
  if (k === "DCA" || k === "DCO") {
    p.peak = clamp(p.peak);
    p.s = clamp(p.s, 0, p.peak);
  } else {
    p.cut = clamp(p.cut);
    p.amount = clamp(p.amount, 0, 99 - p.cut);
    p.s = clamp(p.s, 0, p.amount);
  }
  for (const key of ["a", "d", "r"] as const) p[key] = clamp(p[key]);
  return p;
}
export function nativeAnalog(p: Analog, k: Kind): Envelope {
  p = normalizeAnalog({ ...p }, k);
  let r, l, s, e;
  if (k !== "DCW" || p.cut === 0) {
    r = [rateFromTime(p.a), rateFromTime(p.d), rateFromTime(p.r)];
    l = [k === "DCW" ? p.amount : p.peak, p.s, 0];
    s = 1;
    e = 2;
  } else {
    r = [99, rateFromTime(p.a), rateFromTime(p.d), rateFromTime(p.r), 0];
    l = [p.cut, p.cut + p.amount, p.cut + p.s, p.cut, 0];
    s = 2;
    e = 4;
  }
  return {
    r: [...r, ...Array(8 - r.length).fill(0)],
    l: [...l, ...Array(8 - l.length).fill(0)],
    s,
    e,
  };
}
// Analog is a view. A multi-stage contour keeps its intermediate steps.
export function controlsFor(e: Envelope, k: Kind): Analog {
  const exact = analogParams(e, k);
  if (exact) return exact;
  const levels = e.l.slice(0, e.e);
  const peak = Math.max(0, ...levels);
  const cut = k === "DCW" && levels.length > 1 ? Math.min(...levels) : 0;
  const sustain = e.s < 0 ? cut : e.l[e.s];
  return {
    a: timeFromRate(e.r[0]),
    d: timeFromRate(e.r[decayIndex(e)]),
    s: Math.max(0, sustain - cut),
    r: timeFromRate(e.r[e.e]),
    cut,
    amount: k === "DCW" ? peak - cut : 0,
    peak: k === "DCW" ? 0 : peak,
  };
}
function decayIndex(e: Envelope) {
  return e.s > 0 ? e.s : Math.max(1, e.e - 1);
}

export function editAnalog(
  e: Envelope,
  k: Kind,
  changes: Partial<Analog>,
): Envelope {
  const before = controlsFor(e, k);
  const p = normalizeAnalog({ ...before, ...changes }, k);
  if (
    (Object.keys(p) as (keyof Analog)[]).every((key) => p[key] === before[key])
  )
    return e;
  // Preserve unused slots and their imported quantization when editing.
  function expand() {
    const result = nativeAnalog(p, k);
    for (let i = result.e + 1; i < 8; i++) {
      result.l[i] = e.l[i];
      result.r[i] = e.r[i];
    }
    return result;
  }
  if (analogParams(e, k)) return expand();
  const out = { ...e, l: e.l.slice(), r: e.r.slice() };
  // Make room for independent rise, decay and release only when needed.
  if (
    !e.e ||
    (e.e === 1 &&
      (p.d !== before.d || p.s !== before.s || p.cut !== before.cut))
  ) {
    return expand();
  }
  if (p.a !== before.a) out.r[0] = rateFromTime(p.a);
  if (p.d !== before.d) out.r[decayIndex(e)] = rateFromTime(p.d);
  if (p.r !== before.r) out.r[e.e] = rateFromTime(p.r);
  const oldPeak = k === "DCW" ? before.amount : before.peak;
  const newPeak = k === "DCW" ? p.amount : p.peak;
  if (oldPeak !== newPeak || before.cut !== p.cut) {
    for (let i = 0; i < e.e; i++) {
      const fraction = oldPeak
        ? (e.l[i] - before.cut) / oldPeak
        : Number(i === 0);
      out.l[i] = clamp(p.cut + fraction * newPeak);
    }
  }
  if (p.s !== before.s) {
    if (out.s < 0) out.s = out.e - 1;
    out.l[out.s] = p.s + p.cut;
  }
  return out;
}
// Relative graphical duration: not calibrated to seconds. Level distance matters too.
export function visualDuration(t: number, delta: number) {
  return 12 + Math.pow(2, t / 20) * (Math.max(1, Math.abs(delta)) / 99) * 5;
}
