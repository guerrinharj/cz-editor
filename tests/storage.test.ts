// @vitest-environment jsdom
import { IDBFactory } from "fake-indexeddb";
import { test, expect, beforeEach, vi } from "vitest";
import {
  defaults,
  library,
  pack,
  unpack,
  raw,
  mergeLibrary,
  userBank,
  factoryBank,
  libraryKey,
  isFactory,
} from "../apps/web/src/lib/storage";
import { decode, frame } from "@cz/sysex/codec";
import fixtures from "./v6.json";
import bank from "@cz/presets/factory-patches.json";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("indexedDB", new IDBFactory());
});
async function oldDb(save?: unknown) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("cz101", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("library");
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("library", save ? "readwrite" : "readonly");
      const store = tx.objectStore("library");
      const op = save ? store.put(save, "tones") : store.get("tones");
      tx.oncomplete = () => {
        db.close();
        resolve(op.result);
      };
      tx.onabort = () => reject(tx.error);
    };
  });
}
const personal = {
  ...defaults[3],
  name: "Baixo",
  id: "personal",
  favorite: true,
};
test("factory file matches original frames and the development export format", () => {
  expect(factoryBank(defaults)).toEqual(bank);
  for (const [i, f] of fixtures.entries())
    expect([...frame(raw(defaults[i]))]).toEqual(f);
  const out = factoryBank([...defaults, personal]);
  expect(pack(unpack(JSON.parse(JSON.stringify(out))))).toEqual(out.patches);
  expect(out.patches.at(-1)?.id).toBe(personal.id);
});
test("new installs use localStorage only, personal edits and deletion survive reopening", async () => {
  expect(await library()).toEqual(defaults);
  expect(await indexedDB.databases()).toHaveLength(0);
  const all = [...defaults, personal];
  await library(all);
  expect(pack(await library())).toEqual(pack(all));
  expect(JSON.parse(localStorage.getItem(libraryKey)!).patches).toHaveLength(1);
  await library(defaults);
  expect(await library()).toEqual(defaults);
  await expect(
    library([{ ...defaults[0], name: "Replaced" }]),
  ).rejects.toThrow();
  expect(await library()).toEqual(defaults);
});
test("migration combines old browser sources, preserves customized factory slots, and runs once", async () => {
  const old = pack(defaults);
  old[0].bytes[14] |= 1;
  old[1].name = "My lead";
  old[2].favorite = true;
  await oldDb(old);
  const legacy = JSON.stringify([personal]);
  localStorage.setItem("cz101-patches", legacy);
  const result = await library();
  expect(result.filter(isFactory)).toHaveLength(defaults.length);
  const users = result.filter((t) => !isFactory(t));
  expect(users).toHaveLength(3);
  expect([...raw(users.find((t) => t.name === "Init Tone")!)]).toEqual(
    old[0].bytes,
  );
  expect(users.some((t) => t.name === "My lead")).toBe(true);
  expect(users.find((t) => t.id === personal.id)?.patch).toEqual(
    personal.patch,
  );
  expect((await library())[2].favorite).toBe(true);
  expect(await oldDb()).toEqual(old);
  expect(localStorage.getItem("cz101-patches")).toBe(legacy);
  await library(defaults);
  expect(await library()).toEqual(defaults);
});
test("legacy and versioned backups merge without overwriting or repeated conflicts", () => {
  const conflict = { ...personal, name: "New name" };
  const old = pack([...defaults, conflict, { ...defaults[1], category: "FX" }]);
  const merged = mergeLibrary([...defaults, personal], old);
  expect(merged).toHaveLength(defaults.length + 3);
  expect(new Set(merged.map((t) => t.id)).size).toBe(merged.length);
  expect(merged[1]).toBe(defaults[1]);
  expect(mergeLibrary(merged, old)).toEqual(merged);
  expect(pack(mergeLibrary(defaults, userBank(merged)))).toEqual(pack(merged));
});
test("arbitrary bytes, native stages and reserved fields survive JSON, storage and SysEx", async () => {
  const base = Uint8Array.from({ length: 128 }, (_, i) => 255 - i);
  const patch = decode(base);
  for (const l of patch.lines)
    for (const e of [l.DCO, l.DCW, l.DCA]) {
      e.e = 7;
      e.s = 5;
      e.r = [1, 10, 30, 42, 99, 95, 26, 0];
      e.l = [2, 64, 70, 24, 97, 1, 22, 0];
    }
  const tone = { ...personal, patch, base };
  await library([...defaults, tone]);
  const reopened = (await library()).at(-1)!;
  expect(reopened.patch).toEqual(patch);
  expect(frame(raw(reopened))).toEqual(frame(raw(tone)));
  expect(raw(unpack(userBank([reopened]))[0])).toEqual(raw(tone));
});
test("unknown schema, partial data and storage failures do not replace existing data", async () => {
  const data = userBank([personal]);
  expect(() => mergeLibrary(defaults, { ...data, schemaVersion: 2 })).toThrow();
  expect(() =>
    mergeLibrary(defaults, { ...data, patches: [...data.patches, {}] }),
  ).toThrow();
  localStorage.setItem(libraryKey, "corrupt");
  await expect(library(defaults)).rejects.toThrow();
  expect(localStorage.getItem(libraryKey)).toBe("corrupt");
  localStorage.setItem(libraryKey, JSON.stringify(data));
  await library();
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  await expect(library(defaults)).rejects.toThrow("quota");
  spy.mockRestore();
  expect(localStorage.getItem(libraryKey)).toBe(JSON.stringify(data));
});

test("quota failure during migration retains the old bank and exposes a recoverable session", async () => {
  const old = pack([personal]);
  await oldDb(old);
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  try {
    await expect(library()).rejects.toMatchObject({
      recovered: expect.arrayContaining([
        expect.objectContaining({ name: personal.name }),
      ]),
    });
    expect(localStorage.getItem(libraryKey)).toBeNull();
    expect(await oldDb()).toEqual(old);
  } finally {
    spy.mockRestore();
  }
  expect((await library()).at(-1)?.name).toBe(personal.name);
});

test("a stale tab cannot replace newer user patches and factory stars remain local", async () => {
  const original = await library();
  await library(
    original.map((t, i) => (i === 0 ? { ...t, favorite: true } : t)),
  );
  expect((await library())[0].favorite).toBe(true);
  expect(defaults[0].favorite).toBe(false);
  const elsewhere = JSON.stringify(userBank([personal]));
  localStorage.setItem(libraryKey, elsewhere);
  await expect(library(defaults)).rejects.toThrow("Library changed");
  expect(localStorage.getItem(libraryKey)).toBe(elsewhere);
});
