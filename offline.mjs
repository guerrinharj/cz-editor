import { readFile, writeFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const assets = [
  "/",
  "/models/casio_cz101_v2.glb",
  ...(await readdir("dist/assets")).map((x) => "/assets/" + x),
];
const version = createHash("sha256")
  .update(await readFile("dist/index.html"))
  .update(await readFile("dist/models/casio_cz101_v2.glb"))
  .digest("hex")
  .slice(0, 16);
await writeFile(
  "dist/sw.js",
  `
const cache='cz101-${version}'
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(${JSON.stringify(
    assets,
  )}))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cz101-')&&k!==cache).map(k=>caches.delete(k))))))
self.addEventListener('fetch',e=>{
 if(new URL(e.request.url).pathname.startsWith('/downloads/')) return
 if(e.request.method==='GET'&&new URL(e.request.url).origin===self.location.origin)
 e.respondWith(caches.open(cache).then(async c=>await c.match(e.request.mode==='navigate'?'/':e.request)||fetch(e.request)))
})
`,
);
