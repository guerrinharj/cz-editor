import { type Patch, factory } from "./cz101/model";
import { encode, decode } from "./cz101/codec";
export interface Tone {
  id: string;
  name: string;
  category: string;
  favorite: boolean;
  patch: Patch;
  base?: Uint8Array;
}
export const categories = [
  "Lead",
  "Bass",
  "Pad",
  "Keys",
  "Strings",
  "Brass",
  "Bell",
  "Percussion",
  "FX",
  "Experimental",
];
export const defaults: Tone[] = factory.map((x, i) => ({
  ...x,
  id: String(i),
  favorite: false,
}));
export const raw = (tone: Tone) => encode(tone.patch, tone.base);
export const pack = (tones: Tone[]) =>
  tones.map((t) => ({
    id: t.id,
    name: t.name,
    category: t.category,
    favorite: t.favorite,
    bytes: [...raw(t)],
  }));
export function unpack(data: ReturnType<typeof pack>): Tone[] {
  if (!Array.isArray(data)) throw Error("Invalid library");
  return data.map(({ id, name, category, favorite, bytes }) => {
    if (
      typeof id !== "string" ||
      typeof name !== "string" ||
      !categories.includes(category) ||
      typeof favorite !== "boolean" ||
      !Array.isArray(bytes) ||
      bytes.length !== 128 ||
      bytes.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
    )
      throw Error("Invalid patch");
    const base = new Uint8Array(bytes);
    return { id, name, category, favorite, base, patch: decode(base) };
  });
}
export function library(save?: Tone[]) {
  return new Promise<Tone[]>((resolve, reject) => {
    const request = indexedDB.open("cz101", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("library");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result,
        tx = db.transaction("library", save ? "readwrite" : "readonly"),
        store = tx.objectStore("library");
      const op = save ? store.put(pack(save), "tones") : store.get("tones");
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        db.close();
        try {
          resolve(save ?? (op.result ? unpack(op.result) : defaults));
        } catch (e) {
          reject(e);
        }
      };
    };
  });
}
