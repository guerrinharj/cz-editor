// @vitest-environment jsdom
import { expect, test, vi, afterEach } from "vitest";
import { parse, frame } from "@cz/sysex/codec";
import { movePointer } from "../apps/web/src/components/instrument/playing";
import {
  virtual,
  recall,
  source,
  midi,
  route,
  listen,
  bytes,
  keyboardOn,
  keyboardOff,
  edit,
  wire,
  panic,
  sequencer,
  useMidi,
} from "../apps/web/src/store";
import { defaults } from "../apps/web/src/lib/storage";
import type { Command } from "../apps/web/src/lib/audio/engines";
import { useSeq, write } from "../apps/web/src/lib/midi/sequencer";
const events: Command[] = [];
const close = vi.fn();
function mock(ready = Promise.resolve()) {
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      audioWorklet = { addModule: () => ready };
      close = close;
    },
  );
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      port = { postMessage: (m: Command) => events.push(m), close: vi.fn() };
      connect() {}
      disconnect() {}
    },
  );
}
afterEach(() => {
  panic();
  virtual.dispose();
  vi.unstubAllGlobals();
  events.length = 0;
});
test("3D pointers, held edits, controller, sequencer and mutually exclusive outputs", async () => {
  mock();
  const sent: number[][] = [];
  const input = { id: "i" } as MIDIInput;
  midi({
    inputs: [input],
    outputs: [
      {
        id: "o",
        state: "connected",
        send: (d: number[]) => sent.push(d),
      } as MIDIOutput,
    ],
  });
  route("o", 0);
  listen("i");
  expect(useMidi.getState().virtual).toBe(true);
  expect(wire.output).toBeUndefined();
  movePointer(1, 48);
  movePointer(2, 50);
  await virtual.initialize();
  movePointer(1, 49);
  movePointer(1);
  movePointer(2);
  expect(events.filter((m) => m.type === "on" || m.type === "off")).toEqual(
    [
      ["on", 48],
      ["on", 50],
      ["off", 48],
      ["on", 49],
      ["off", 49],
      ["off", 50],
    ].map(([type, value]) => ({ type, value })),
  );
  const rx = (...data: number[]) =>
    input.onmidimessage!({ data: Uint8Array.from(data) } as MIDIMessageEvent);
  rx(144, 70, 100);
  rx(176, 64, 127);
  rx(128, 70, 0);
  rx(176, 64, 0);
  expect(events.slice(-4)).toEqual([
    { type: "on", value: 70 },
    { type: "sustain", value: 1 },
    { type: "off", value: 70 },
    { type: "sustain", value: 0 },
  ]);
  write({ notes: [45], gate: 75, tie: false, velocity: 90 });
  sequencer.play();
  expect(useSeq.getState().head).toBe(0);
  sequencer.stop();
  expect(events.slice(-2)).toEqual([
    { type: "on", value: 45 },
    { type: "off", value: 45 },
  ]);
  virtual.hold = true;
  keyboardOn(60, "a");
  keyboardOff(60, "a");
  edit((p) => (p.depth = 22));
  expect(events.at(-1)).toMatchObject({
    type: "vibrato",
    params: { depth: 22 },
  });
  edit((p) => (p.lines[0].DCW.l[1] = 31));
  expect(events.at(-1)?.type).toBe("patch");
  expect(virtual.notes.has(60)).toBe(true);
  recall(defaults[1]);
  expect(events.slice(-2)).toEqual([
    { type: "patch", patch: defaults[1].patch },
    { type: "on", value: 60 },
  ]);
  virtual.hold = false;
  const before = bytes();
  expect(sent).toEqual([]);
  source(false);
  expect(virtual.notes.size).toBe(0);
  expect(close).toHaveBeenCalled();
  const [payload] = parse(before);
  payload.set([32, 33, 0, 48, 224, 8, 5, 6, 0], 5);
  expect(sent[0]).toEqual([...frame(payload)]);
  const length = events.length;
  keyboardOn(61, "b");
  expect(events.length).toBe(length);
  source(true);
  await virtual.initialize();
  expect(sent).toContainEqual([128, 61, 0]);
  expect(bytes()).toEqual(before);
  expect(wire.notes.size).toBe(0);
});
test("release and disposal while the worklet loads cannot resurrect notes", async () => {
  let done!: () => void;
  mock(new Promise<void>((resolve) => (done = resolve)));
  keyboardOn(60, "a");
  keyboardOff(60, "a");
  const ready = virtual.initialize();
  done();
  await ready;
  expect(events.some((m) => m.type === "on")).toBe(false);
  virtual.dispose();
  events.length = 0;
  keyboardOn(62, "b");
  const late = virtual.initialize();
  virtual.dispose();
  await late;
  expect(events).toEqual([]);
});

test("DAC switch survives worklet startup without patch edits", async () => {
  mock();
  const original = bytes();
  virtual.setLoFi(true);
  try {
    await virtual.initialize();
    expect(events).toContainEqual({ type: "loFi", enabled: true });
    keyboardOn(60, "key");
    const previous = events.length;
    virtual.setLoFi(false);
    expect(events.slice(previous)).toEqual([{ type: "loFi", enabled: false }]);
    expect(virtual.notes.has(60)).toBe(true);
    expect(bytes()).toEqual(original);
  } finally {
    virtual.setLoFi(false);
  }
});
