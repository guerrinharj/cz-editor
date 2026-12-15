import { type Patch, kinds } from "./model";
export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function int(x: unknown, max: number, min = 0): x is number {
  return typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
}
// Some local exports store the editor model instead of packed SysEx bytes.
export function nativePatch(value: unknown): value is Patch {
  if (!record(value)) return false;
  const bounds = {
    mode: 3,
    oct: 2,
    sign: 1,
    detOct: 3,
    detNote: 11,
    fine: 60,
    vwave: 3,
    delay: 99,
    rate: 99,
    depth: 99,
    mod: 2,
  };
  return (
    Object.entries(bounds).every(([key, max]) => int(value[key], max)) &&
    Array.isArray(value.lines) &&
    value.lines.length === 2 &&
    value.lines.every(
      (line) =>
        record(line) &&
        int(line.w1, 8, 1) &&
        int(line.w2, 8) &&
        int(line.DCAkey, 9) &&
        int(line.DCWkey, 9) &&
        kinds.every((k) => {
          const e = line[k];
          return (
            record(e) &&
            int(e.e, 7) &&
            int(e.s, e.e - 1, -1) &&
            [e.r, e.l].every(
              (a) =>
                Array.isArray(a) &&
                a.length === 8 &&
                a.every((n) => int(n, 99)),
            )
          );
        }),
    )
  );
}
