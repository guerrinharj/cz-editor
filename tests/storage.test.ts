import "fake-indexeddb/auto";
import { test, expect } from "vitest";
import { defaults, library, pack } from "../src/lib/storage";
test("IndexedDB survives reopening and deletion", async () => {
  await library(defaults);
  expect(pack(await library())).toEqual(pack(defaults));
  await library([]);
  expect(await library()).toEqual([]);
});
