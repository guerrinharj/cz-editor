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
    expect(sent.filter((m) => m[0] === 240)).toEqual([[...bytes()]]);
    expect(useMidi.getState().vibPending).toBe(false);
  } finally {
    listen("");
    route("", 0);
    vi.useRealTimers();
  }
});
