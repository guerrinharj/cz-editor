// Store identifiers and controls only. Browser grants and live ports are checked anew.
type Key =
  | "hardware"
  | "midi"
  | "input"
  | "output"
  | "channel"
  | "audio"
  | "device"
  | "mono"
  | "level"
  | "monitor";
const prefix = "cz-editor.connection.";
const session = new Map<Key, string>();
export function remembered(key: Key) {
  const cached = session.get(key);
  if (cached !== undefined) return cached;
  try {
    return localStorage.getItem(prefix + key) ?? "";
  } catch {
    return "";
  }
}
export function remember(key: Key, value: string | number) {
  const text = String(value);
  session.set(key, text);
  try {
    localStorage.setItem(prefix + key, text);
  } catch {
    /* Private browsing: keep session preferences. */
  }
}
export function numberSetting(key: Key, max: number, fallback = 0) {
  const text = remembered(key),
    n = Number(text);
  return text !== "" && Number.isInteger(n) && n >= 0 && n <= max
    ? n
    : fallback;
}
export async function permissionState(name: "microphone" | "midi") {
  try {
    const result = await navigator.permissions.query({
      name,
      ...(name === "midi" ? { sysex: true } : {}),
    } as PermissionDescriptor);
    return result.state;
  } catch {
    // Some browsers support capture or SysEx without exposing a permission query.
    return "unknown" as const;
  }
}
