import { transform } from "esbuild";
import { JSDOM } from "jsdom";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const html = await readFile("dist/index.html", "utf8");
const { window } = new JSDOM(html, {
  url: "https://localhost/",
  runScripts: "outside-only",
});
const doc = window.document;
window.structuredClone = structuredClone;
const css = await readFile(
  "dist" + doc.querySelector("link[rel=stylesheet]").getAttribute("href"),
  "utf8",
);
const bundle = await readFile(
  "dist" + doc.querySelector("script").getAttribute("src"),
  "utf8",
);
window.eval((await transform(bundle, { format: "iife" })).code);
await new Promise((resolve) => setTimeout(resolve, 100));
for (const name of [
  "piano",
  "graphs",
  "graph",
  "control",
  "deck",
  "brand",
  "oscillators",
]) {
  assert(doc.querySelector("." + name), name);
  assert(css.includes("." + name), name);
}
assert.equal(doc.querySelectorAll(".piano button").length, 49);
assert.equal(doc.querySelectorAll(".graph").length, 2);
assert(css.includes("." + doc.querySelector("#root>div").className));
const asset = "/models/casio_cz101_v2.glb";
assert.deepEqual(
  await readFile("dist" + asset),
  await readFile("apps/web/public" + asset),
);
assert((await readFile("dist/sw.js", "utf8")).includes(asset));
// Deliver the UI messages to the real built processor with a mock Web Audio host.
let Processor,
  processor,
  closed = false;
window.AudioContext = class {
  state = "running";
  audioWorklet = {
    async addModule(url) {
      assert.match(url, /^\/assets\/processor-/);
      assert((await readFile("dist/sw.js", "utf8")).includes(url));
      const source = await readFile("dist" + url, "utf8");
      new Function(
        "AudioWorkletProcessor",
        "registerProcessor",
        "sampleRate",
        source,
      )(
        class {
          port = {};
        },
        (name, ctor) => {
          assert.equal(name, "cz-pd");
          Processor = ctor;
        },
        44100,
      );
    },
  };
  close() {
    closed = true;
  }
};
window.AudioWorkletNode = class {
  constructor() {
    processor = new Processor();
    this.port = {
      postMessage: (data) =>
        processor.port.onmessage({ data: structuredClone(data) }),
      close() {},
    };
  }
  connect() {}
  disconnect() {}
};
const [virtual, hardware] = doc.querySelectorAll(".soundSource button");
assert.equal(virtual.getAttribute("aria-pressed"), "true");
const key = (type) =>
  window.dispatchEvent(
    new window.KeyboardEvent(type, { key: "a", code: "KeyA" }),
  );
key("keydown");
for (let i = 0; i < 100 && !processor; i++)
  await new Promise((r) => setTimeout(r, 10));
assert(processor, "worklet loading");
const block = new Float32Array(128);
function render(blocks) {
  for (let i = 0; i < blocks; i++) processor.process([], [[block]]);
  return Math.max(...block.map(Math.abs));
}
assert(render(32) > 0.005);
for (let i = 0; i < 200; i++) {
  processor.port.onmessage({
    data: {
      type: "vibrato",
      params: {
        rate: i % 100,
        depth: 99 - (i % 100),
        delay: i % 7,
        vwave: i % 4,
      },
    },
  });
  assert(render(1) > 0.0001, "silent or invalid block during vibrato");
}
key("keyup");
assert.equal(render(800), 0);
key("keydown");
assert(render(40) > 0.005);
hardware.click();
assert(closed);
assert.equal(render(1), 0);
window.close();
console.log(
  "Production DOM, CSS and worklet audio with mock Web Audio host OK",
);
