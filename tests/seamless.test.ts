import { test, expect, vi, afterEach } from "vitest";
import { Bridge } from "@cz/synthesis/bridge";
import { Transport } from "../apps/web/src/lib/midi/transport";

afterEach(() => {
  vi.useRealTimers();
});
test.each([44100, 48000])(
  "bridges repeated MIDI gaps and returns to dry stereo at %i Hz",
  (rate) => {
    const bridge = new Bridge(rate);
    let phase = 0;
    function run(ms: number, hz: number) {
      const n = Math.round((rate * ms) / 1000);
      const left = Float32Array.from({ length: n }, () =>
        hz ? 0.75 * Math.sin((phase += (2 * Math.PI * hz) / rate)) : 0,
      );
      const out = [new Float32Array(n), new Float32Array(n)];
      bridge.process([left, left.map((x) => -x)], out);
      return { left, out };
    }
    const dry = run(350, 220);
    expect(dry.out[0]).toEqual(dry.left);
    for (const buffer of [100, 180, 250, 300]) {
      bridge.cover(130, buffer, 40);
      run(10, 220);
      const { out } = run(110, 0);
      const rms = Math.sqrt(
        out[0].reduce((s, x) => s + x * x, 0) / out[0].length,
      );
      expect(rms).toBeGreaterThan(0.45);
      expect(
        out[0].every((v, i) => v === -out[1][i] && Math.abs(v) <= 0.75),
      ).toBe(true);
      const wet = run(130, 330);
      expect(wet.out[0].slice(-256)).toEqual(wet.left.slice(-256));
    }
    bridge.cover(140, 180, 40);
    bridge.reset();
    expect(run(10, 0).out[0].every((v) => v === 0)).toBe(true);
  },
);
function setup() {
  vi.useFakeTimers();
  const sent: number[][] = [];
  const wire = new Transport(
    () => {},
    () => {},
  );
  wire.route(
    {
      state: "connected",
      send: (data: number[]) => sent.push(data),
    } as MIDIOutput,
    2,
  );
  wire.retrigger = true;
  wire.on(60, "a", 75);
  wire.on(64, "b", 86);
  vi.advanceTimersByTime(10);
  sent.length = 0;
  return { wire, sent };
}
test("staggered waits for DIN, retains velocity and skips released notes", () => {
  const { wire, sent } = setup();
  wire.mode = "Staggered";
  wire.scheduler.queue(new Uint8Array(264).fill(240));
  vi.advanceTimersByTime(100);
  expect(sent).toHaveLength(1);
  vi.advanceTimersByTime(10);
  expect(sent.slice(1)).toEqual([
    [130, 60, 0],
    [146, 60, 75],
  ]);
  wire.off(64, "b");
  vi.advanceTimersByTime(100);
  expect(sent.slice(3)).toEqual([[130, 64, 0]]);
  wire.scheduler.queue(Uint8Array.of(240, 247), true);
  wire.panic();
  vi.advanceTimersByTime(500);
  expect(sent.filter((x) => x[0] === 146)).toHaveLength(1);
});
test("Seamless skips retrigger without monitoring and covers a transmitted update", () => {
  const { wire, sent } = setup();
  wire.mode = "Seamless";
  wire.scheduler.queue(Uint8Array.of(240, 247));
  expect(sent).toHaveLength(1);
  const cover = vi.fn(() => true);
  wire.coverGap = cover;
  wire.scheduler.queue(new Uint8Array(264).fill(240));
  vi.advanceTimersByTime(300);
  expect(cover).toHaveBeenCalledWith(expect.closeTo(108.32));
  expect(sent.slice(-2)).toEqual([
    [146, 60, 75],
    [146, 64, 86],
  ]);
});
