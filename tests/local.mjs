// Run the same cases with the built-in runner on machines without Vitest.
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { test } from "node:test";
import { createRequire } from "node:module";
const dom = new JSDOM("<body></body>", { url: "http://localhost" });
for (const key of [
  "window",
  "document",
  "HTMLElement",
  "Node",
  "MutationObserver",
  "getComputedStyle",
  "navigator",
])
  Object.defineProperty(globalThis, key, {
    value: dom.window[key],
    configurable: true,
  });
const { outputFiles } = await build({
  stdin: {
    contents: "export * from './tests/cases';export * from './tests/uiCases'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  define: { "import.meta.env.DEV": "true" },
  plugins: [
    {
      name: "worklet",
      setup(b) {
        b.onLoad({ filter: /processor\.ts$/ }, () => ({
          contents: 'export default "unused"',
        }));
      },
    },
  ],
  platform: "node",
  external: [
    "react",
    "react-dom",
    "zustand",
    "three",
    "@react-three/*",
    "@testing-library/*",
  ],
  jsx: "automatic",
  loader: { ".css": "empty" },
  outfile: "bundle.js",
  write: false,
});
const mod = { exports: {} };
new Function("module", "require", outputFiles[0].text)(
  mod,
  createRequire(import.meta.url),
);
mod.exports.suite(test);
mod.exports.componentSuite(test);
