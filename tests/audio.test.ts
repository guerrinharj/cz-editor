import { expect, test } from "vitest";
import { CZ } from "../src/lib/audio/dsp";
import { pd, Oscillator, speed, Stage, target } from "../src/lib/audio/phase";
import { makePatch } from "../src/lib/cz101/model";
import { parse, frame, encode, decode } from "../src/lib/cz101/codec";
import fixtures from "./v6.json";

const hz = 48000;
function play(s: CZ, size = 4800) {
  const output = new Float32Array(size);
  s.render(output);
  return output;
}
function frequency(s: CZ) {
  play(s, 4800);
  const y = play(s, hz);
  return y.reduce((sum, x, i) => sum + Number(x >= 0 && y[i - 1] < 0), 0);
}
function sine() {
  const p = makePatch();
  p.lines[0].DCW.l.fill(0);
  return p;
}
test("eight PD functions, DCW deformation and alternating cycles", () => {
  const wave = (w: number, d: number) =>
    Array.from({ length: 128 }, (_, i) => pd(w, i / 128, d));
  expect(
    new Set(Array.from({ length: 8 }, (_, i) => wave(i + 1, 790).join())).size,
  ).toBe(8);
  expect(wave(1, 0)).toEqual(wave(2, 0));
  expect(wave(1, 900)).not.toEqual(wave(1, 0));
  const osc = new Oscillator(),
    l = makePatch().lines[0];
  l.w2 = 2;
  expect(Array.from({ length: 256 }, () => osc.next(l, 1 / 128, 790))).toEqual([
    ...wave(1, 790),
    ...wave(2, 790),
  ]);
});
test("A4, bend, octave and native DCO level 66", () => {
  const p = sine(),
    s = new CZ(hz, p);
  s.on(69);
  expect(frequency(s)).toBeCloseTo(440, 0);
  s.pitchBend(16383);
  expect(Math.abs(frequency(s) - 494)).toBeLessThanOrEqual(1);
  s.pitchBend(8192);
  p.lines[0].DCO.l[1] = 66;
  s.load(p);
  expect(frequency(s)).toBe(880);
  p.oct = 2;
  s.load(p);
  expect(frequency(s)).toBe(440);
});
test("native rates, eight steps, sustain, release and end", () => {
  const e = {
    s: 5,
    e: 7,
    l: [52, 80, 76, 54, 31, 70, 33, 0],
    r: Array(8).fill(99),
  };
  const a = new Stage("DCA");
  a.configure(e, hz);
  const seen = new Set<number>();
  for (let i = 0; i < 4000; i++) {
    seen.add(a.index);
    a.next(e, hz);
  }
  expect(a.value).toBe(target("DCA", 70));
  a.release(e, hz, 1);
  for (let i = 0; i < 4000; i++) {
    seen.add(a.index);
    a.next(e, hz);
  }
  expect(seen.size).toBe(8);
  expect(a.done).toBe(true);
  expect(a.value).toBe(0);
  expect(speed("DCW", 90) / speed("DCW", 50)).toBeGreaterThan(32);
});
test("polyphony, pedal priority, retrigger, glide, panic and natural release", () => {
  const p = makePatch(),
    s = new CZ(hz, p);
  for (let i = 0; i < 9; i++) s.on(60 + i);
  expect(s.count()).toBe(8);
  expect(s.voices.some((v) => v.note === 60)).toBe(false);
  p.mode = 2;
  s.load(p);
  expect(s.count()).toBe(4);
  s.sustain(true);
  s.off(68);
  s.on(70);
  expect(s.voices.some((v) => v.note === 68)).toBe(false);
  s.on(70);
  expect(s.count()).toBe(4);
  s.panic();
  expect(play(s).every((x) => x === 0)).toBe(true);
  s.glide = 0.5;
  s.on(48);
  s.on(60);
  play(s, hz / 4);
  expect(s.voices[1].current).toBeCloseTo(54);
  s.sustain(true);
  s.off(60);
  s.off(48);
  play(s, hz);
  expect(s.count()).toBe(2);
  s.sustain(false);
  play(s, hz * 2);
  expect(s.count()).toBe(0);
});
test("DCW, waveform and DCA sustain edits do not restart phase or attack", () => {
  const p = sine(),
    s = new CZ(hz, p);
  s.on(60);
  play(s, hz);
  const v = s.voices[0],
    phase = v.a.osc.position;
  p.lines[0].DCW.l[1] = 82;
  p.lines[0].w1 = 2;
  p.lines[0].DCA.l[1] = 93;
  s.load(p);
  expect(v.a.osc.position).toBe(phase);
  play(s);
  expect(v.a.dcw).toBe(target("DCW", 82));
  expect(v.a.amp.value).toBe(target("DCA", 93));
  expect(v.a.amp.index).toBe(1);
  expect(v.age).toBe(hz + 4800);
});
test("independent line selection, detune, ring, noise, key follow and delayed vibrato", () => {
  const p = makePatch();
  const run = () => {
    const s = new CZ(hz, p);
    s.on(72);
    return Buffer.from(play(s, 12000).buffer);
  };
  const ref = run();
  p.depth = 40;
  p.rate = 48;
  p.delay = 99;
  expect(run().equals(ref)).toBe(true);
  p.delay = 0;
  const waves = new Set(
    Array.from({ length: 4 }, (_, i) => {
      p.vwave = i;
      return run().toString("base64");
    }),
  );
  expect(waves.size).toBe(4);
  p.depth = 0;
  p.lines[0].DCWkey = 9;
  expect(run().equals(ref)).toBe(false);
  p.lines[0].DCWkey = 0;
  p.lines[0].DCAkey = 9;
  expect(run().equals(ref)).toBe(false);
  p.lines[0].DCAkey = 0;
  p.mode = 1;
  p.lines[1].w1 = 3;
  expect(run().equals(ref)).toBe(false);
  p.mode = 2;
  const doubled = run();
  p.mode = 3;
  const plain = run();
  expect(plain.equals(doubled)).toBe(false);
  p.fine = 30;
  const tuned = run();
  expect(tuned.equals(plain)).toBe(false);
  p.mod = 1;
  const ring = run();
  p.mod = 2;
  const noise = run();
  expect(ring.equals(tuned) || noise.equals(tuned) || noise.equals(ring)).toBe(
    false,
  );
});
test("rendering the original editor SysEx tones preserves all bytes", () => {
  for (const f of fixtures) {
    const [raw] = parse(Uint8Array.from(f)),
      p = decode(raw),
      s = new CZ(hz, p);
    s.on(60);
    expect(play(s, hz).some((x) => x !== 0)).toBe(true);
    expect([...frame(encode(p, raw))]).toEqual(f);
  }
});

test("vibrato edits slew pitch across blocks without resetting voices or envelopes", () => {
  for (const sampleRate of [44100, 48000]) {
    const p = sine(),
      s = new CZ(sampleRate, p);
    s.on(69);
    play(s, sampleRate);
    const voice = s.voices[0],
      phase = voice.lfo,
      stage = voice.a.amp.index;
    s.vibrato({ rate: 99, vwave: 3, delay: 0, depth: 99 });
    play(s, 1);
    expect(Math.abs(voice.modulation)).toBeLessThan(0.3);
    expect(voice.lfo - phase).toBeLessThan(0.0001);
    let previous = voice.modulation;
    for (let i = 0; i < 200; i++) {
      s.vibrato({
        rate: i % 100,
        depth: 99 - (i % 100),
        delay: i % 5 === 0 ? 99 : 0,
        vwave: i % 4,
      });
      for (let j = 0; j < 128; j++) {
        const y = play(s, 1);
        if (
          !Number.isFinite(y[0]) ||
          Math.abs(voice.modulation - previous) > 0.55
        )
          throw Error("pitch discontinuity");
        previous = voice.modulation;
      }
    }
    expect(voice.age).toBe(sampleRate + 25601);
    expect(voice.a.amp.index).toBe(stage);
    s.vibrato({ rate: 0, depth: 0, delay: 0, vwave: 0 });
    play(s, 2048);
    expect(voice.modulation).toBe(0);
  }
});
