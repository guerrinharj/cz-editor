import { frame, parse } from "../src/lib/cz101/codec";
import { czFrame } from "../src/lib/midi/czFrame";
import { defaults } from "../src/lib/patchLibrary";
import { test, expect, vi } from "vitest";
import {
  begin,
  finish,
  source,
  midi,
  route,
  listen,
  edit,
  wire,
  bytes,
  useMidi,
} from "../src/store";
test("vibrato coalesces across pedal, release tails and new notes", () => {
  vi.useFakeTimers();
  const sent: number[][] = [];
  const input = { id: "in" } as MIDIInput;
  const rx = (...data: number[]) =>
    input.onmidimessage!({ data: Uint8Array.from(data) } as MIDIMessageEvent);
  source(false);
  midi({
    inputs: [input],
    outputs: [
      {
        id: "out",
        state: "connected",
        send: (d: number[]) => sent.push(d),
      } as MIDIOutput,
    ],
  });
  route("out", 0);
  listen("in");
  try {
    begin();
    edit((p) => (p.rate = 30));
    vi.advanceTimersByTime(800);
    expect(sent).toHaveLength(0);
    finish();
    rx(144, 60, 100);
    rx(176, 64, 127);
    edit((p) => (p.depth = 33));
    rx(128, 60, 0);
    vi.advanceTimersByTime(1500);
    expect(sent).toHaveLength(0);
    rx(176, 64, 0);
    vi.advanceTimersByTime(450);
    expect(sent).toHaveLength(0);
    wire.on(64, "key");
    edit((p) => (p.rate = 50));
    vi.advanceTimersByTime(750);
    wire.off(64, "key");
    edit((p) => (p.fine = 5));
    vi.advanceTimersByTime(499);
    expect(sent.filter((m) => m[0] === 240)).toHaveLength(0);
    expect(useMidi.getState().vibPending).toBe(true);
    vi.advanceTimersByTime(200);
    const [payload] = parse(bytes());
    payload.set([0, 0, 0, 50, 224, 9, 33, 37, 0], 5);
    expect(sent.filter((m) => m[0] === 240)).toEqual([[...frame(payload)]]);
    expect(useMidi.getState().vibPending).toBe(false);
  } finally {
    listen("");
    route("", 0);
    vi.useRealTimers();
  }
});

test("editing vibrato produces the RHODES device bytes without rewriting other fields", () => {
  const rhodes = defaults.find((t) => t.name === "RHODES")!;
  const base = rhodes.base!.slice();
  expect([...base.slice(5, 14)]).toEqual([28, 28, 0, 52, 224, 10, 11, 12, 0]);
  expect(czFrame(rhodes.patch, base)).toEqual(frame(base));
  const edited = { ...rhodes.patch, delay: 0, rate: 60, depth: 20 };
  const expected = base.slice();
  expected.set([0, 0, 0, 60, 224, 14, 20, 21, 0], 5);
  expect(czFrame(edited, base, 3)).toEqual(frame(expected, 3));
  expect(base).toEqual(rhodes.base);
  base[6] = 99;
  expect(czFrame(rhodes.patch, base)).toEqual(frame(base));
});
