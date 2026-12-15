import factory from "@cz/presets/factory-patches.json";
import { expect, test } from "vitest";
import {
  advance,
  duration,
  position,
  seek,
  milliseconds,
  type Transport,
} from "@cz/tempo-sync/clock";
import { defaults, pack, unpack, raw } from "@cz/presets/patchLibrary";
import { nativePatch } from "@cz/cz-core/validation";
import { controlsFor, editAnalog } from "@cz/cz-core/analog";
import { parse, frame } from "@cz/sysex/codec";
import { czFrame } from "@cz/sysex/czFrame";
import fixtures from "./v6.json";

const meter = { numerator: 7, denominator: 8 } as const;
const clock: Transport = {
  meter,
  bpm: 120,
  playing: true,
  source: "host",
  quarters: 0,
  sample: 0,
};
test("quarter-note divisions, meter, pickups and tuplets", () => {
  expect(
    ([1, 2, 4, 8, 16, 32] as const).map((note) => duration({ note }, meter)),
  ).toEqual([4, 2, 1, 0.5, 0.25, 0.125]);
  expect(duration({ bars: 3 }, meter)).toBe(10.5);
  expect(duration({ note: 8, feel: "triplet" }, meter) * 3).toBe(1);
  expect(milliseconds(duration({ note: 8, feel: "dotted" }, meter), 120)).toBe(
    375,
  );
  expect(position(4.25, meter)).toEqual({ bar: 1, beat: 1.5 });
  expect(position(-0.5, meter)).toEqual({ bar: -1, beat: 6 });
});
test("tempo segments, seek, stop, multiple wraps and optional samples", () => {
  const first = advance(clock, 24000, 48000);
  expect(first.quarters).toBe(1);
  const next = advance({ ...first, bpm: 60 }, 24000, 48000);
  expect(next).toMatchObject({ quarters: 1.5, sample: 48000 });
  const stopped = { ...next, playing: false };
  expect(advance(stopped, 128, 44100)).toBe(stopped);
  const jumped = seek(clock, 2);
  expect(jumped.sample).toBeUndefined();
  expect(
    advance({ ...jumped, loop: { start: 2, end: 4 } }, 156000, 48000),
  ).toMatchObject({ quarters: 2.5, sample: undefined });
  expect(
    advance({ ...clock, loop: { start: 0, end: 2 } }, 48000, 48000),
  ).toMatchObject({ quarters: 0, sample: 48000 });
  expect(() =>
    advance({ ...clock, loop: { start: 2, end: 2 } }, 128, 48000),
  ).toThrow();
  expect(() => milliseconds(1, 0)).toThrow();
});
test("versioned banks retain factory bytes, independent envelopes and editorial metadata", () => {
  const bank = { schemaVersion: 1, patches: pack(defaults) };
  expect(bank.patches).toEqual(factory.patches);
  expect(fixtures).toHaveLength(5);
  const saved = unpack(JSON.parse(JSON.stringify(bank)));
  saved.forEach((tone, i) => {
    expect(nativePatch(tone.patch)).toBe(true);
    if (i < fixtures.length) expect([...frame(raw(tone))]).toEqual(fixtures[i]);
    expect(czFrame(tone.patch, tone.base, 15).slice(4, 7)).toEqual(
      Uint8Array.of(127, 32, 96),
    );
    expect(tone.base).toEqual(
      parse(frame(Uint8Array.from(factory.patches[i].bytes)))[0],
    );
  });
  const tone = saved[0];
  tone.name = "My CZ";
  tone.favorite = true;
  const env = tone.patch.lines[0].DCO;
  const original = structuredClone(env);
  const controls = controlsFor(env, "DCO");
  tone.patch.lines[0].DCO = editAnalog(env, "DCO", {
    a: controls.a === 42 ? 43 : 42,
  });
  expect(defaults[0].patch.lines[0].DCO).toEqual(original);
  expect(env).toEqual(original);
  const [copy] = unpack({ ...bank, patches: pack([tone]) });
  expect(copy.name).toBe("My CZ");
  expect(copy.favorite).toBe(true);
  expect(raw(copy)).toEqual(raw(tone));
  expect(() => unpack({ ...bank, schemaVersion: 2 })).toThrow();
});
