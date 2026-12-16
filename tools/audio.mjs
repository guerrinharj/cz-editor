// Exercise the shipped worklet in 128-sample blocks without a browser or MIDI.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { buildSync } from "esbuild";
import assert from "node:assert/strict";
const codec = buildSync({
  entryPoints: ["packages/sysex/codec.ts"],
  bundle: true,
  write: false,
  format: "cjs",
});
const api = {};
runInNewContext(codec.outputFiles[0].text, { module: api, Uint8Array });
const { parse, decode, encode } = api.exports;
const file = readdirSync("dist/assets").find((n) =>
  /^processor-.*\.js$/.test(n),
);
if (!file) throw Error("Run npm run build first");
let Worklet;
const hz = 48000;
runInNewContext(readFileSync("dist/assets/" + file, "utf8"), {
  sampleRate: hz,
  AudioWorkletProcessor: class {
    port = {};
  },
  registerProcessor(name, ctor) {
    assert.equal(name, "cz-pd");
    Worklet = ctor;
  },
});
const loFi = process.env.LO_FI === "1";
function render(patch, note) {
  const node = new Worklet();
  const send = (data) => node.port.onmessage({ data });
  send({ type: "patch", patch });
  if (loFi) send({ type: "loFi", enabled: true });
  send({ type: "on", value: note });
  const track = new Float32Array(7 * hz);
  for (let i = 0; i < track.length; i += 128) {
    if (i === hz * 6) send({ type: "off", value: note });
    node.process([], [[track.subarray(i, i + 128)]]);
  }
  send({ type: "panic", value: 0 });
  const silence = new Float32Array(128);
  node.process([], [[silence]]);
  assert(silence.every((v) => v === 0));
  assert(track.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  return track;
}
function wav(track) {
  const data = Buffer.alloc(44 + track.length * 2);
  data.write("RIFF");
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(hz, 24);
  data.writeUInt32LE(hz * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(track.length * 2, 40);
  track.forEach((v, i) => data.writeInt16LE(Math.round(v * 32767), 44 + i * 2));
  return data;
}
function fft(x) {
  if (x.length === 1) return [[x[0], 0]];
  const a = fft(x.filter((_, i) => !(i % 2))),
    b = fft(x.filter((_, i) => i % 2));
  return Array.from({ length: x.length }, (_, i) => {
    const j = i % a.length,
      t = (-2 * Math.PI * i) / x.length,
      c = Math.cos(t),
      s = Math.sin(t);
    return [
      a[j][0] + c * b[j][0] - s * b[j][1],
      a[j][1] + s * b[j][0] + c * b[j][1],
    ];
  });
}
const n = 8192,
  note = Number(process.env.NOTE ?? 60);
assert(Number.isInteger(note) && note >= 0 && note <= 127);
const files = process.argv.slice(2);
const bank = files.length
  ? files.flatMap((f) => parse(new Uint8Array(readFileSync(f))))
  : JSON.parse(readFileSync("tests/v6.json", "utf8")).map(
      (f) => parse(Uint8Array.from(f))[0],
    );
const dir = loFi ? "test-results/audio-lofi" : "test-results/audio";
mkdirSync(dir, { recursive: true });
const paths = [];
for (const [i, raw] of bank.entries()) {
  const p = decode(raw);
  const data = render(p, note);
  assert.deepEqual([...encode(p, raw)], [...raw]);
  const peak = data.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  if (!files.length) assert(peak > 0);
  const bins = fft(
    data
      .slice(4800, 4800 + n)
      .map((v, j) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n))),
  )
    .slice(0, n / 2)
    .map(([a, b]) => (Math.hypot(a, b) * 4) / n);
  const db = bins.map((m) => 20 * Math.log10(Math.max(1e-6, m)));
  const fundamental = (bins.indexOf(Math.max(...bins)) * hz) / n;
  console.log(
    "Patch",
    i + 1,
    "peak",
    peak.toFixed(5),
    "strongest FFT bin",
    fundamental.toFixed(1),
    "Hz",
  );
  writeFileSync(dir + "/" + (i + 1) + ".wav", wav(data));
  writeFileSync(
    dir + "/" + (i + 1) + ".csv",
    "Hz,dBFS\n" + db.map((v, k) => [(k * hz) / n, v].join(",")).join("\n"),
  );
  const points = (arr, y) =>
    Array.from(arr, (v, j) =>
      [20 + (j * 960) / arr.length, y(v).toFixed(2)].join(","),
    ).join(" ");
  paths.push(
    `<g transform="translate(0 ${i * 270})"><text x="20" y="18">Patch ${i + 1} · MIDI ${note} · 100–120 ms</text><path d="M20 80H980M20 245H980" stroke="#878787"/><polyline points="${points(data.slice(4800, 5760), (v) => 80 - (v * 50) / (peak || 1))}"/><text x="20" y="150">FFT Hann · 0–24 kHz · 0 to −100 dBFS</text><polyline points="${points(db, (v) => 155 - 0.9 * Math.max(-100, v))}"/></g>`,
  );
}
writeFileSync(
  dir + "/compare.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${270 * bank.length}"><style>text{font:14px monospace;fill:#efe2b6}polyline{stroke:#9ab6e2;fill:none}</style><rect width="100%" height="100%" fill="#262728"/>${paths.join("")}</svg>`,
);
