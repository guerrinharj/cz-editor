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
  "utf8"
);
const bundle = await readFile(
  "dist" + doc.querySelector("script").getAttribute("src"),
  "utf8"
);
window.eval(bundle);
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
assert.equal(doc.querySelectorAll(".piano button").length, 37);
assert.equal(doc.querySelectorAll(".graph").length, 2);
assert(css.includes("." + doc.querySelector("#root>div").className));
window.close();
console.log("Production DOM and CSS selectors OK");
