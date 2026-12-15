import { test, vi, expect } from "vitest";
import {
  listen,
  midi,
  route,
  source,
  useMidi,
  usePatch,
  bytes,
  wire,
} from "../apps/web/src/store";
import { currentSoundRequest } from "@cz/sysex/codec";
import fixtures from "./v6.json";

test("CZ panel changes read the last program only, without echo or stale replies", () => {
  vi.useFakeTimers();
  const sent: number[][] = [];
  const input = { id: "i" } as MIDIInput;
  const rx = (...data: number[]) =>
    input.onmidimessage!({ data: Uint8Array.from(data) } as MIDIMessageEvent);
  const reply = (i: number) =>
    rx(240, 68, 0, 0, 112, 48, ...fixtures[i].slice(7));
  const pc = (n: number) => rx(0xc0, n);
  source(false);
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
  listen("i");
  route("o", 0);
  try {
    const before = bytes();
    rx(0xc1, 1);
    pc(80);
    expect(useMidi.getState().reading).toBe(false);
    wire.scheduler.queue(bytes(), false, true);
    pc(0);
    pc(1);
    vi.advanceTimersByTime(120);
    expect(sent).toEqual([currentSoundRequest()]);
    pc(2);
    pc(3);
    reply(1);
    expect(bytes()).toEqual(before);
    vi.advanceTimersByTime(120);
    reply(3);
    expect([...bytes()]).toEqual(fixtures[3]);
    expect(usePatch.getState().tone.name).toBe("CZ Program 04");
    expect(useMidi.getState().reading).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(sent).toEqual([currentSoundRequest(), currentSoundRequest()]);
    midi({ autoRead: false });
    pc(1);
    expect(useMidi.getState().reading).toBe(false);
    midi({ autoRead: true });
    pc(2);
    listen("");
    vi.advanceTimersByTime(5000);
    expect(sent.length).toBe(2);
  } finally {
    route("", 0);
    listen("");
    vi.useRealTimers();
  }
});
