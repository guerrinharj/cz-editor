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
export function simplifiedParams(e: Envelope, k: Kind): Analog {
  const peak = Math.max(...e.l.slice(0, e.e + 1)),
    sus = e.s >= 0 ? e.l[e.s] : 0;
  if (k !== "DCW")
    return {
      cut: 0,
      amount: 0,
      peak,
      a: timeFromRate(e.r[0]),
      d: timeFromRate(e.r[Math.max(0, e.s)]),
      s: Math.min(peak, sus),
      r: timeFromRate(e.r[e.e]),
    };
  return {
    peak: 0,
    cut: 0,
    amount: peak,
    a: timeFromRate(e.r[0]),
    d: timeFromRate(e.r[Math.max(0, e.s)]),
    s: Math.min(peak, sus),
    r: timeFromRate(e.r[e.e]),
  };
}
// Relative graphical duration: not calibrated to seconds. Level distance matters too.
export function visualDuration(t: number, delta: number) {
  return 12 + Math.pow(2, t / 20) * (Math.max(1, Math.abs(delta)) / 99) * 5;
}
