import { readFile } from "node:fs/promises";
import { test, expect } from "vitest";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Box3, Mesh, OrthographicCamera, Vector3, Texture } from "three";
import { getParts, fitCamera, depression, travel } from "@cz/ui/geometry";
import {
  keyNumbers,
  midiFromKey,
  Playing,
  transposed,
} from "../apps/web/src/components/instrument/playing";
import { Transport } from "../apps/web/src/lib/midi/transport";
import {
  source,
  wire,
  listen,
  midi,
  route,
  useMidi,
  keyboardOn,
  keyboardOff,
  panic,
} from "../apps/web/src/store";

test("GLB · original meshes, rear pivots, camera and 49 ray targets at each size", async () => {
  const data = await readFile("apps/web/public/models/casio_cz101_v2.glb");
  const loader = new GLTFLoader();
  // Node has no image decoder. Only texture loading is stubbed for the geometry test.
  loader.register(() => ({
    name: "test-texture",
    loadTexture: async () => new Texture(),
  }));
  const { scene } = await loader.parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
    "",
  );
  scene.updateMatrixWorld(true);
  const { keys, hit } = getParts(scene);
  expect(keys.size).toBe(49);
  expect([...keys.keys()].sort((a, b) => a - b)).toEqual(keyNumbers);
  const camera = new OrthographicCamera();
  const bounds = new Box3().setFromObject(scene);
  for (const [w, h] of [
    [1920, 1080],
    [1440, 900],
    [1280, 800],
    [390, 844],
  ]) {
    fitCamera(camera, w * 0.97, Math.min(w * 0.27, h * 0.29));
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const point = new Vector3(x, y, z).project(camera);
          expect(
            Math.max(Math.abs(point.x), Math.abs(point.y)),
          ).toBeLessThanOrEqual(1);
        }
    for (const [n, key] of keys) {
      const geometry = (key as Mesh).geometry;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      expect(box.min.z).toBeCloseTo(0);
      const center = key
        .localToWorld(new Vector3(0, box.max.y, box.max.z * 0.82))
        .project(camera);
      expect(
        midiFromKey(hit(camera, center.x, center.y)?.name ?? ""),
        "note " + n,
      ).toBe(n);
    }
    for (const name of [
      "pitch_bend",
      "volume_fader",
      "button_09",
      "button_16",
    ]) {
      const center = scene
        .getObjectByName(name)!
        .getWorldPosition(new Vector3())
        .project(camera);
      expect(
        hit(camera, center.x, center.y)
          ?.name.replace("preset_label_1", "button_09")
          .replace("preset_label_8", "button_16"),
      ).toBe(name);
    }
  }
});
test("key settles with faster attack than return and stays at rest", () => {
  expect(travel(0, true, 0.016)).toBeGreaterThan(
    depression - travel(depression, false, 0.016),
  );
  let a = 0;
  for (let i = 0; i < 20; i++) a = travel(a, true, 0.016);
  expect(a).toBe(depression);
  for (let i = 0; i < 30; i++) a = travel(a, false, 0.016);
  expect(a).toBe(0);
});
test("glissando, independent pointers, unison, transposition and release outside", () => {
  const messages: number[][] = [];
  const t = new Transport(
    () => {},
    () => {},
  );
  t.route(
    {
      state: "connected",
      send: (d: number[]) => messages.push(d),
    } as MIDIOutput,
    2,
  );
  const p = new Playing(
    (n, id) => t.on(n, id),
    (n, id) => t.off(n, id),
  );
  p.move("one", 36);
  p.move("two", 48);
  p.move("one", 36);
  p.move("one", 37);
  p.move("three", 48);
  p.move("two");
  p.release();
  expect(messages).toEqual([
    [146, 36, 100],
    [146, 48, 100],
    [130, 36, 0],
    [146, 37, 100],
    [130, 37, 0],
    [130, 48, 0],
  ]);
  for (const k of keyNumbers) expect(transposed(k, 48)).toBe(k);
  expect(transposed(36, 60)).toBe(48);
  expect(transposed(84, 36)).toBe(72);
});
test("external channel drives key state without echo, Hold, panic and polyphony", () => {
  const messages: number[][] = [];
  const input = { id: "i", onmidimessage: null } as MIDIInput;
  const output = {
    id: "o",
    state: "connected",
    send: (d: number[]) => messages.push(d),
  } as MIDIOutput;
  midi({ inputs: [input], outputs: [output] });
  source(false);
  route("o", 0);
  listen("i");
  const rx = (...data: number[]) =>
    input.onmidimessage!.call(input, {
      data: Uint8Array.from(data),
    } as MIDIMessageEvent);
  try {
    rx(145, 52, 90);
    rx(144, 60, 100);
    rx(144, 67, 90);
    expect(useMidi.getState().external).toEqual([60, 67]);
    rx(128, 60, 0);
    rx(144, 67, 0);
    expect(useMidi.getState().external).toEqual([]);
    expect(messages).toEqual([]);
    wire.hold = true;
    keyboardOn(48, "a");
    keyboardOff(48, "a");
    expect(wire.notes.has(48)).toBe(true);
    keyboardOn(48, "a");
    expect(wire.notes.has(48)).toBe(false);
    wire.hold = false;
    for (let i = 36; i < 45; i++) keyboardOn(i, "k" + i);
    expect(wire.notes.size).toBe(8);
    expect(wire.notes.has(36)).toBe(false);
    panic();
    expect(wire.notes.size).toBe(0);
    expect(messages).toContainEqual([176, 123, 0]);
  } finally {
    wire.hold = false;
    listen("");
    route("", 0);
    midi({ inputs: [], outputs: [] });
  }
});
