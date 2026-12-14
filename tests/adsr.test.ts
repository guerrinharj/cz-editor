import { test, expect } from "vitest";
import { defaults, raw } from "../src/lib/patchLibrary";
import { controlsFor, editAnalog } from "../src/lib/cz101/analog";
import { kinds } from "../src/lib/cz101/model";
test("all factory envelopes expose ADSR without modifying their data", () => {
  for (const tone of defaults) {
    const before = raw(tone);
    for (const line of tone.patch.lines)
      for (const kind of kinds) {
        const env = line[kind],
          controls = controlsFor(env, kind);
        expect(
          Object.values(controls).every(
            (n) => Number.isInteger(n) && n >= 0 && n <= 99,
          ),
        ).toBe(true);
        expect(editAnalog(env, kind, controls)).toBe(env);
        const attack = controls.a === 50 ? 25 : 50;
        const edited = editAnalog(env, kind, { a: attack });
        expect(controlsFor(edited, kind).a).toBe(attack);
        if (env.e > 0) {
          expect(edited.l).toEqual(env.l);
          expect(edited.s).toBe(env.s);
          expect(edited.e).toBe(env.e);
        }
      }
    expect(raw(tone)).toEqual(before);
  }
});
