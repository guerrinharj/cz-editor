import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const { outputFiles } = await build({
  stdin: {
    contents: `
 export {CZ} from '@cz/synthesis/dsp'
 export {defaults} from '@cz/presets/patchLibrary'
 `,
    resolveDir: import.meta.dirname,
  },
  bundle: true,
  format: "esm",
  write: false,
});
const { CZ, defaults } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const cases = [];
for (const [rate, size] of [
  [44100, 63],
  [48000, 128],
  [96000, 511],
]) {
  for (const tone of defaults)
    cases.push({ rate, size, tone: { ...tone, base: [...tone.base] } });
}
const result = spawnSync(process.argv[2], ["render"], {
  input: cases.map((c) => JSON.stringify(c)).join("\n") + "\n",
  maxBuffer: 64 * 1024 * 1024,
});
assert.equal(result.status, 0, String(result.stderr));
const samples = new Float32Array(
  result.stdout.buffer,
  result.stdout.byteOffset,
  result.stdout.length / 4,
);
let offset = 0,
  peak = 0;
for (const { rate, tone } of cases) {
  const synth = new CZ(rate, tone.patch);
  const ref = new Float32Array(rate);
  synth.render(ref.subarray(0, 13));
  synth.on(60);
  synth.render(ref.subarray(13, rate / 4));
  synth.on(67);
  synth.render(ref.subarray(rate / 4, rate / 2));
  synth.off(60);
  synth.render(ref.subarray(rate / 2, (3 * rate) / 4));
  synth.off(67);
  synth.render(ref.subarray((3 * rate) / 4));
  let sum = 0,
    max = 0;
  for (const x of ref) {
    const error = Math.abs(x - samples[offset++]);
    max = Math.max(max, error);
    sum += error * error;
  }
  peak = Math.max(max, peak);
  const rms = Math.sqrt(sum / rate);
  assert.ok(
    rms < 1e-5 && max < 1e-3,
    `${tone.name} at ${rate}, RMS ${rms}, max ${max}`,
  );
}
assert.equal(offset, samples.length);
console.log(
  cases.length,
  "native/reference renders, peak absolute error",
  peak,
);
