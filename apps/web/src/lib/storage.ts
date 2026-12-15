import {
  defaults,
  mergeLibrary,
  userBank,
  type Tone,
} from "@cz/presets/patchLibrary";
export * from "@cz/presets/patchLibrary";

export const libraryKey = "cz-editor.library";
// Only inspect CZ-specific library keys on this origin.
const previousKey =
  /^cz(?:101|editor)?(?:user)?(?:patches|library|patchlibrary|tones)(?:v\d+)?$/i;
export class MigrationError extends Error {
  constructor(
    public recovered: Tone[],
    reason: unknown,
  ) {
    super("Migration incomplete · " + String(reason));
  }
}

// Read the previous release once. Never create, modify or delete a legacy store.
async function legacyIndexedDB(): Promise<unknown> {
  if (typeof indexedDB === "undefined") return;
  if (
    indexedDB.databases &&
    !(await indexedDB.databases()).some((db) => db.name === "cz101")
  )
    return;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("cz101");
    request.onupgradeneeded = () => {
      request.transaction?.abort();
      resolve(undefined);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        if (!db.objectStoreNames.contains("library")) {
          resolve(undefined);
          return;
        }
        const get = db
          .transaction("library", "readonly")
          .objectStore("library")
          .get("tones");
        get.onerror = () => reject(get.error);
        get.onsuccess = () => resolve(get.result);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}

async function migrate() {
  let tones = defaults;
  const errors: unknown[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (
      !key ||
      key === libraryKey ||
      !previousKey.test(key.replace(/[._:-]/g, ""))
    )
      continue;
    try {
      const value = JSON.parse(localStorage.getItem(key)!);
      tones = mergeLibrary(
        tones,
        value?.schemaVersion === undefined
          ? (value?.patches ?? value?.tones ?? value)
          : value,
      );
    } catch (e) {
      errors.push(e);
    }
  }
  try {
    const old = await legacyIndexedDB();
    if (old !== undefined) tones = mergeLibrary(tones, old);
  } catch (e) {
    errors.push(e);
  }
  if (errors.length) throw new MigrationError(tones, errors[0]);
  return tones;
}

// Do not let an outdated tab silently replace another tab's library.
let snapshot: string | undefined;
export async function library(save?: Tone[]): Promise<Tone[]> {
  const text = localStorage.getItem(libraryKey);
  if (save) {
    if (text !== null && snapshot !== text) {
      mergeLibrary(defaults, JSON.parse(text));
      throw Error("Library changed · back up this session and reload");
    }
    const serialized = JSON.stringify(userBank(save));
    localStorage.setItem(libraryKey, serialized);
    snapshot = serialized;
    return save;
  }
  if (text !== null) {
    const tones = mergeLibrary(defaults, JSON.parse(text));
    snapshot = text;
    return tones;
  }
  const migrated = await migrate();
  if (localStorage.getItem(libraryKey) !== null) return library();
  try {
    return await library(migrated);
  } catch (error) {
    throw new MigrationError(migrated, error);
  }
}
