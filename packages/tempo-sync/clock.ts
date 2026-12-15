export type ClockSource = "internal" | "host" | "external";
export type NoteValue = 1 | 2 | 4 | 8 | 16 | 32;
export interface Meter {
  numerator: number;
  denominator: NoteValue;
}
export type Division =
  | { bars: number }
  | { note: NoteValue; feel?: "straight" | "triplet" | "dotted" };
export interface Transport {
  source: ClockSource;
  bpm: number;
  meter: Meter;
  playing: boolean;
  quarters: number;
  sample?: number;
  loop?: { start: number; end: number };
}
function positive(value: number) {
  if (!Number.isFinite(value) || value <= 0)
    throw RangeError("Expected a positive finite value");
  return value;
}
function count(value: number) {
  if (!Number.isSafeInteger(value)) throw RangeError("Expected an integer");
  return positive(value);
}
export function duration(d: Division, meter: Meter) {
  if ("bars" in d)
    return (
      (count(d.bars) * count(meter.numerator) * 4) / count(meter.denominator)
    );
  return (
    (4 / count(d.note)) *
    (d.feel === "triplet" ? 2 / 3 : d.feel === "dotted" ? 1.5 : 1)
  );
}
export function milliseconds(quarters: number, bpm: number) {
  return (60000 / positive(bpm)) * quarters;
}
// Zero-based within a constant-meter segment. The host supplies the segment origin.
export function position(quarters: number, meter: Meter) {
  const beats = (quarters * count(meter.denominator)) / 4;
  const bar = Math.floor(beats / count(meter.numerator));
  return { bar, beat: beats - bar * meter.numerator };
}
export function seek(
  t: Transport,
  quarters: number,
  sample?: number,
): Transport {
  if (
    !Number.isFinite(quarters) ||
    (sample !== undefined && !Number.isSafeInteger(sample))
  )
    throw RangeError("Invalid position");
  return { ...t, quarters, sample };
}
// Split at tempo changes. Sample position is the running frame counter, even across musical loops.
export function advance(t: Transport, frames: number, rate: number): Transport {
  if (!Number.isSafeInteger(frames) || frames < 0)
    throw RangeError("Invalid frame count");
  if (!t.playing) return t;
  let q = t.quarters + ((frames / positive(rate)) * positive(t.bpm)) / 60;
  if (t.loop) {
    const { start, end } = t.loop;
    const length = positive(end - start);
    if (q >= end) q = start + ((q - end) % length);
  }
  return seek(t, q, t.sample === undefined ? undefined : t.sample + frames);
}
