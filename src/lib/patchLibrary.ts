import bank from "../data/factory-patches.json";
import { type Patch, kinds } from "./cz101/model";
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
export const raw = (tone: Tone) => encode(tone.patch, tone.base);
export const pack = (tones: Tone[]) =>
  tones.map((t) => ({
    id: t.id,
    name: t.name,
    category: t.category,
    favorite: t.favorite,
    bytes: [...raw(t)],
  }));

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function int(x: unknown, max: number, min = 0): x is number {
  return typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
}
function bytes(data: unknown) {
  if (
    !Array.isArray(data) ||
    data.length !== 128 ||
    !data.every((n) => int(n, 255))
  )
    throw Error("Invalid CZ patch bytes");
  return Uint8Array.from(data);
}
// Some local exports store the editor model instead of packed SysEx bytes.
function nativePatch(value: unknown): value is Patch {
  if (!record(value)) return false;
  const bounds = {
    mode: 3,
    oct: 2,
    sign: 1,
    detOct: 3,
    detNote: 11,
    fine: 60,
    vwave: 3,
    delay: 99,
    rate: 99,
    depth: 99,
    mod: 2,
  };
  return (
    Object.entries(bounds).every(([key, max]) => int(value[key], max)) &&
    Array.isArray(value.lines) &&
    value.lines.length === 2 &&
    value.lines.every(
      (line) =>
        record(line) &&
        int(line.w1, 8, 1) &&
        int(line.w2, 8) &&
        int(line.DCAkey, 9) &&
        int(line.DCWkey, 9) &&
        kinds.every((k) => {
          const e = line[k];
          return (
            record(e) &&
            int(e.e, 7) &&
            int(e.s, e.e - 1, -1) &&
            [e.r, e.l].every(
              (a) =>
                Array.isArray(a) &&
                a.length === 8 &&
                a.every((n) => int(n, 99)),
            )
          );
        }),
    )
  );
}

function readTone(value: unknown, legacy: boolean, index: number): Tone {
  if (!record(value)) throw Error("Invalid patch");
  const { name } = value;
  const id = legacy ? String(value.id ?? "legacy-" + index) : value.id;
  const category = value.category ?? (legacy ? "Keys" : undefined);
  const favorite = value.favorite ?? (legacy ? false : undefined);
  if (
    typeof name !== "string" ||
    typeof id !== "string" ||
    !id.trim() ||
    typeof category !== "string" ||
    !categories.includes(category) ||
    typeof favorite !== "boolean"
  )
    throw Error("Invalid patch metadata");
  const meta = { id, name, category, favorite };
  if (legacy && value.bytes === undefined && nativePatch(value.patch)) {
    const original = value.base;
    const base =
      original == null
        ? undefined
        : bytes(record(original) ? Object.values(original) : original);
    return { ...meta, base, patch: value.patch };
  }
  const base = bytes(value.bytes);
  return { ...meta, base, patch: decode(base) };
}

export function readBank(data: unknown) {
  if (Array.isArray(data))
    return {
      patches: data.map((t, i) => readTone(t, true, i)),
      favorites: [] as string[],
    };
  if (!record(data) || data.schemaVersion !== 1 || !Array.isArray(data.patches))
    throw Error("Unsupported library schema");
  const favorites = data.factoryFavorites ?? [];
  if (
    !Array.isArray(favorites) ||
    !favorites.every((id) => typeof id === "string")
  )
    throw Error("Invalid factory favorites");
  return {
    patches: data.patches.map((t, i) => readTone(t, false, i)),
    favorites: favorites as string[],
  };
}
export const unpack = (data: unknown) => readBank(data).patches;
export const defaults = unpack(bank);
const factoryById = new Map(defaults.map((t) => [t.id, t]));
if (!defaults.length || factoryById.size !== defaults.length)
  throw Error("Empty bank or duplicate factory ID");
export const isFactory = (t: Tone) => factoryById.has(t.id);

function equivalent(a: Tone, b: Tone) {
  if (a.name !== b.name || a.category !== b.category) return false;
  const right = raw(b);
  return raw(a).every((v, i) => v === right[i]);
}

// Resolve collisions deterministically so importing the same backup again is idempotent.
export function mergeLibrary(existing: Tone[], data: unknown) {
  const { patches, favorites } = readBank(data);
  const byId = new Map(existing.map((t) => [t.id, t]));
  for (const tone of patches) {
    let id = tone.id;
    let suffix = 1;
    while (true) {
      const prior = byId.get(id);
      if (!prior) {
        byId.set(id, { ...tone, id });
        break;
      }
      if (equivalent(prior, tone)) {
        if (tone.favorite && !prior.favorite)
          byId.set(id, { ...prior, favorite: true });
        break;
      }
      id = tone.id + "~" + suffix++;
    }
  }
  for (const id of favorites) {
    const t = byId.get(id);
    if (t && isFactory(t) && !t.favorite)
      byId.set(id, { ...t, favorite: true });
  }
  return [...byId.values()];
}

export function userBank(tones: Tone[]) {
  const users: Tone[] = [],
    factoryFavorites: string[] = [];
  const ids = new Set<string>();
  for (const t of tones) {
    if (ids.has(t.id)) throw Error("Duplicate patch ID");
    ids.add(t.id);
    const factory = factoryById.get(t.id);
    if (!factory) users.push(t);
    else {
      if (t !== factory && !equivalent(t, factory))
        throw Error("Factory patches are read-only");
      if (t.favorite) factoryFavorites.push(t.id);
    }
  }
  return { schemaVersion: 1, patches: pack(users), factoryFavorites };
}
export function factoryBank(tones: Tone[]) {
  const users = userBank(tones);
  return {
    schemaVersion: 1,
    patches: [
      ...pack(defaults),
      ...users.patches.map((t) => ({ ...t, favorite: false })),
    ],
  };
}
