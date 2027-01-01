import { kinds, seq, type Patch } from "@cz/cz-core/model";
import { patchBounds } from "@cz/cz-core/validation";
import type { ParameterId } from "./protocol";

export const parameters: { id: ParameterId; min: number; max: number }[] = [];
function add(id: string, max: number, min = 0) {
  parameters.push({ id: id as ParameterId, min, max });
}
for (const [key, max] of Object.entries(patchBounds)) add(key, max);
for (const i of [0, 1]) {
  const line = "lines." + i + ".";
  add(line + "w1", 8, 1);
  add(line + "w2", 8);
  add(line + "DCAkey", 9);
  add(line + "DCWkey", 9);
  for (const k of kinds) {
    const env = line + k + ".";
    add(env + "e", 7);
    add(env + "s", 6, -1);
    for (const key of ["r", "l"])
      for (const j of seq(8)) add(env + key + "." + j, 99);
  }
}
// Paths are always selected from the registry, never supplied by the WebView.
export function field(patch: Patch, id: ParameterId) {
  const path = id.split(".");
  const key = path.pop()!;
  let parent: unknown = patch;
  for (const part of path) parent = (parent as Record<string, unknown>)[part];
  return { parent: parent as Record<string, number>, key };
}
export function value(patch: Patch, id: ParameterId) {
  const { parent, key } = field(patch, id);
  return parent[key];
}
