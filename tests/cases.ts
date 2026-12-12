import { useSeq, empty } from "../src/lib/midi/sequencer";
import { sampleWave, wavePath } from "../src/lib/cz101/waveform";
import { scopePath } from "../src/lib/cz101/scope";
import assert from "node:assert/strict";
import fixtures from "./v6.json";
import { decode, encode, frame, parse } from "../src/lib/cz101/codec";
import { nativeAnalog, analogParams } from "../src/lib/cz101/analog";
import { factory, kinds, makePatch } from "../src/lib/cz101/model";
import { Transport } from "../src/lib/midi/transport";
import { Scheduler } from "../src/lib/midi/scheduler";
import { connect } from "../src/lib/midi/connection";
import { memoryDb } from "./memoryDb";
import { library, defaults, pack, unpack, raw } from "../src/lib/storage";
import {
  usePatch,
  edit,
  begin,
  finish,
  historyMove,
  enable,
  listen,
  route,
  useMidi,
  source,
  wire,
  readCurrent,
  sequencer,
} from "../src/store";
type Test = (name: string, run: () => void | Promise<void>) => void;
export function suite(test: Test) {
  test("sum uses aligned phases and a fixed display scale", () => {
    assert.equal(sampleWave(1, 0.25) + sampleWave(2, 0.25), 0.5);
    assert.ok(wavePath(1, 2).includes("L100 15.75"));
    assert.equal(wavePath(2, 1), wavePath(1, 2));
    assert.equal(wavePath(1, 0), wavePath(1, 1));
  });
  test("scope responds to envelopes, line routing, modulation and vibrato", () => {
    const p = makePatch(),
      baseline = scopePath(p);
    assert.equal(scopePath(p), baseline);
    p.lines[1].w1 = 2;
    assert.equal(scopePath(p), baseline);
    for (const k of kinds) {
      const changed = structuredClone(p);
      changed.lines[0][k].l[0] = 25;
      assert.notEqual(scopePath(changed), baseline);
    }
    p.mode = 3;
    const mix = scopePath(p);
    assert.notEqual(mix, baseline);
    p.mod = 1;
    assert.notEqual(scopePath(p), mix);
    p.mod = 2;
    assert.notEqual(scopePath(p), mix);
    p.mod = 0;
    p.depth = 63;
    const vibrato = scopePath(p);
    assert.notEqual(vibrato, mix);
    for (const k of ["rate", "delay", "vwave"] as const) {
      const changed = { ...p, [k]: k === "vwave" ? 3 : 75 };
      assert.notEqual(scopePath(changed), vibrato);
    }
  });
  test("vibrato guard holds full frames, coalesces edits and cancels cleanly", () => {
    let now = 0,
      playing = true;
    const sent: number[] = [],
      pending: boolean[] = [];
    const q = new Scheduler(
      () => 0,
      (d) => {
        sent.push(d[0]);
        return now;
      },
      () => now,
    );
    q.playing = () => playing;
    q.onVibratoPending = (v) => pending.push(v);
    q.queue(Uint8Array.of(1), false, true);
    now = 600;
    q.queue(Uint8Array.of(2));
    assert.deepEqual(sent, []);
    playing = false;
    q.schedule();
    assert.deepEqual(sent, [2]);
    now = 610;
    q.queue(Uint8Array.of(3), false, true);
    now = 950;
    q.schedule();
    assert.deepEqual(sent, [2]);
    now = 1100;
    q.schedule();
    assert.deepEqual(sent, [2, 3]);
    q.queue(Uint8Array.of(4), false, true);
    q.cancel(true);
    now = 2000;
    q.schedule();
    assert.deepEqual(sent, [2, 3]);
    assert.deepEqual(pending, [true, false, true, false, true, false]);
  });
  test("vibrato ranges round trip without changing line data", () => {
    const p = makePatch(),
      base = encode(p);
    for (let n = 0; n < 100; n++) {
      p.vwave = n % 4;
      p.rate = n;
      p.delay = n;
      p.depth = n;
      const data = encode(p, base);
      assert.deepEqual(data.slice(14), base.slice(14));
      assert.deepEqual(decode(data), p);
    }
  });
  factory.forEach(({ name, patch }, i) =>
    test("v6 · " + name, () => {
      const bytes = encode(patch);
      assert.deepEqual([...frame(bytes)], fixtures[i]);
      assert.deepEqual(decode(bytes), patch);
      assert.deepEqual(parse(frame(bytes)), [bytes]);
    }),
  );
  test("unmodified bytes and independent fields", () => {
    const b = Uint8Array.from({ length: 128 }, (_, i) => 255 - i);
    const p = decode(b);
    assert.deepEqual(encode(p, b), b);
    p.sign = 1 - p.sign;
    const expected = b.slice();
    expected[1] = p.sign;
    assert.deepEqual(encode(p, b), expected);
  });
  test("bank / reply / invalid header, nibbles and lengths", () => {
    const a = fixtures[0],
      reply = [...a.slice(0, 5), 48, ...a.slice(7)];
    assert.equal(parse(Uint8Array.from([...a, ...reply])).length, 2);
    for (const bad of [
      a.slice(1),
      a.slice(0, -1),
      a.with(1, 1),
      a.with(9, 16),
      a.with(5, 1),
    ])
      assert.equal(parse(Uint8Array.from(bad)).length, 0);
    assert.throws(() => frame(new Uint8Array(127)));
    assert.throws(() => frame(encode(makePatch()), 16));
  });
  for (const k of kinds)
    test(k + " ADSR and clipping", () => {
      const env = makePatch().lines[0][k],
        p = analogParams(env, k)!;
      assert.deepEqual(nativeAnalog(p, k), env);
      const e = nativeAnalog(
        { ...p, cut: 45, peak: 21, amount: 98, s: 99, a: -4, r: 100 },
        k,
      );
      assert.deepEqual(
        e.l.slice(0, e.e + 1),
        k === "DCW" ? [45, 99, 99, 45, 0] : [21, 21, 0],
      );
      assert.equal(e.r[0], 99);
      assert.equal(e.r[k === "DCW" ? 3 : 2], 0);
      assert.equal(analogParams({ ...e, s: -1 }, k), null);
    });
  test("end point and sustain bits all positions", () => {
    for (let end = 0; end < 8; end++)
      for (let s = -1; s < end; s++) {
        const p = makePatch();
        Object.assign(p.lines[1].DCA, { s, e: end });
        const e = decode(encode(p)).lines[1].DCA;
        assert.equal(e.e, end);
        assert.equal(e.s, s);
        assert.equal(e.l[end], 0);
      }
  });
  test("backup and validation", () => {
    const data = pack(defaults);
    assert.deepEqual(unpack(data).map(raw), defaults.map(raw));
    data[0].bytes[0] = 256;
    assert.throws(() => unpack(data));
  });
  test("save, reopen and delete with transaction double", async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    Object.defineProperty(globalThis, "indexedDB", {
      value: memoryDb(),
      configurable: true,
    });
    try {
      await library(defaults);
      assert.deepEqual(pack(await library()), pack(defaults));
      await library([]);
      assert.deepEqual(await library(), []);
    } finally {
      if (original) Object.defineProperty(globalThis, "indexedDB", original);
      else Reflect.deleteProperty(globalThis, "indexedDB");
    }
  });
  test("noncanonical bytes survive unrelated stage edits", () => {
    const b = encode(makePatch());
    b[24] = 1;
    b[25] = 1;
    b[14] |= 1;
    b[15] |= 4;
    const patch = decode(b);
    patch.lines[0].DCA.r[0] = 17;
    patch.mod = 1;
    const out = encode(patch, b);
    assert.deepEqual(out.slice(24, 37), b.slice(24, 37));
    assert.equal(out[14], b[14]);
    assert.equal(out[15], 36);
  });
  test("multi-source release and bend center", () => {
    const sent: number[][] = [];
    const out = {
      state: "connected",
      send: (d: number[]) => sent.push(d),
    } as MIDIOutput;
    const t = new Transport(
      () => {},
      () => {},
    );
    t.route(out, 0);
    t.on(60, "key");
    t.on(60, "touch");
    t.off(60, "touch");
    assert.equal(sent.length, 1);
    t.off(60, "key");
    t.bend(8192);
    assert.deepEqual(sent, [
      [144, 60, 100],
      [128, 60, 0],
      [224, 0, 64],
    ]);
  });
  test("one undo per drag and redo", () => {
    begin();
    edit((p) => (p.fine = 10));
    edit((p) => (p.fine = 20));
    finish();
    historyMove();
    assert.equal(usePatch.getState().tone.patch.fine, 0);
    historyMove(true);
    assert.equal(usePatch.getState().tone.patch.fine, 20);
    historyMove();
  });
  test("continuous gesture, congestion, final state, deduplication", () => {
    let now = 0,
      busy = 0;
    const sent: number[][] = [];
    const q = new Scheduler(
      () => busy,
      (d) => {
        sent.push([now, d[0]]);
        return now;
      },
      () => now,
    );
    q.interval = 125;
    for (; now <= 330; now += 10) q.queue(Uint8Array.of(now / 10));
    busy = 480;
    now = 400;
    q.schedule();
    now = 480;
    q.schedule();
    now = 620;
    q.queue(Uint8Array.of(33));
    assert.deepEqual(sent, [
      [0, 0],
      [130, 13],
      [260, 26],
      [480, 33],
    ]);
  });
  test("DIN scheduling, retrigger, hold, panic, channel", () => {
    const sent: { d: number[]; t: number }[] = [];
    const out = {
      state: "connected",
      send: (d: number[], t: number) => sent.push({ d, t }),
    } as MIDIOutput;
    const t = new Transport(
      () => {},
      () => {},
    );
    t.route(out, 1);
    t.hold = true;
    t.retrigger = true;
    t.on(50, "x");
    t.off(50, "x");
    t.scheduler.queue(frame(encode(makePatch()), 1));
    return new Promise<void>((resolve, reject) =>
      setTimeout(() => {
        try {
          t.route(out, 2);
          assert.equal(t.notes.size, 0);
          assert.deepEqual(
            sent.map((x) => x.d[0]),
            [145, 129, 240, 145, 129, 177, 225],
          );
          assert.ok(sent[3].t - sent[2].t >= 104);
          resolve();
        } catch (e) {
          reject(e);
        }
      }, 40),
    );
  });
  test("Live Send delivers the last state automatically during a gesture", async () => {
    const messages: Uint8Array[] = [];
    const out = {
      state: "connected",
      send: (data: number[]) => {
        if (data[0] === 240) messages.push(Uint8Array.from(data));
      },
    } as MIDIOutput;
    const wait = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));
    source(false);
    wire.route(out, 0);
    wire.scheduler.interval = 125;
    try {
      begin();
      edit((p) => (p.fine = 1));
      edit((p) => (p.fine = 2));
      await wait(165);
      assert.equal(messages.length, 2);
      edit((p) => (p.fine = 3));
      edit((p) => (p.fine = 4));
      finish();
      await wait(165);
      assert.equal(decode(parse(messages.at(-1)!)[0]).fine, 4);
    } finally {
      finish();
      wire.route(undefined, 0);
      wire.scheduler.interval = 250;
      historyMove();
    }
  });
  test("permission denied, mocked ports, RX, disconnect", async () => {
    const input = {
      id: "i",
      state: "connected",
      onmidimessage: null as null | ((e: { data: number[] }) => void),
    };
    const sent: number[][] = [];
    const output = {
      id: "o",
      state: "connected",
      send: (m: number[]) => {
        sent.push(m);
      },
    };
    const access = {
      inputs: new Map([["i", input]]),
      outputs: new Map([["o", output]]),
      sysexEnabled: false,
      onstatechange: () => {},
    };
    Object.defineProperty(navigator, "requestMIDIAccess", {
      configurable: true,
      value: async (o: unknown) => {
        assert.deepEqual(o, { sysex: true });
        return access;
      },
    });
    try {
      await assert.rejects(
        connect(() => {}),
        /denied/,
      );
      access.sysexEnabled = true;
      await enable();
      listen("i");
      source(false);
      route("o", 0);
      input.onmidimessage!({ data: [144, 60, 100] });
      assert.equal(useMidi.getState().log[0], "RX 90 3C 64");
      sequencer.record();
      for (const data of [
        [145, 72, 100],
        [144, 60, 90],
        [144, 64, 80],
        [128, 60, 0],
        [144, 64, 0],
      ])
        input.onmidimessage!({ data });
      assert.deepEqual(useSeq.getState().steps[0].notes, [60, 64]);
      assert.equal(useSeq.getState().cursor, 1);
      assert.equal(sent.length, 0);
      sequencer.play();
      assert.deepEqual(sent.slice(-2), [
        [144, 60, 90],
        [144, 64, 90],
      ]);
      sequencer.stop();
      assert.deepEqual(sent.slice(-2), [
        [128, 60, 0],
        [128, 64, 0],
      ]);
      useSeq.setState({ steps: Array.from({ length: 32 }, empty), cursor: 0 });
      readCurrent();
      assert.deepEqual(sent.at(-1), [240, 68, 0, 0, 112, 16, 96, 112, 49, 247]);
      const reply = [240, 68, 0, 0, 112, 48, ...fixtures[1].slice(7)];
      input.onmidimessage!({ data: reply.with(7, 32) });
      assert.equal(useMidi.getState().reading, true);
      input.onmidimessage!({ data: reply });
      assert.equal(useMidi.getState().reading, false);
      assert.deepEqual([...frame(raw(usePatch.getState().tone))], fixtures[1]);
      assert.equal(sent.filter((m) => m[0] === 240).length, 1);
      wire.on(60, "key");
      output.state = "disconnected";
      access.onstatechange();
      assert.equal(wire.notes.size, 0);
      assert.equal(useMidi.getState().output, "");
    } finally {
      Reflect.deleteProperty(navigator, "requestMIDIAccess");
    }
  });
}
