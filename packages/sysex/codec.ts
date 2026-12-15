import {
  type Kind,
  type Envelope,
  type Patch,
  clamp,
  seq,
  makePatch,
  WC,
  VIB,
  KF,
  kinds,
  offsets,
} from "@cz/cz-core/model";
export function curve(n: number, kind: string) {
  if (kind === "rate") {
    if (n < 32) return (n + 1) * 32;
    if (n < 48) return 0x460 + (n - 32) * 64;
    if (n < 64) return 0x8e0 + (n - 48) * 128;
    if (n < 80) return 0x11e0 + (n - 64) * 256;
    if (n < 96) return 0x23e0 + (n - 80) * 512;
    return 0x47e0 + (n - 96) * 1024;
  }
  if (n < 32) return n + (kind === "depth" ? 1 : 0);
  let v = 31;
  for (let i = 32; i <= n; i++) v += 2 ** (1 + Math.floor((i - 32) / 16));
  if (kind === "depth") v += 2 ** (1 + Math.floor((n - 32) / 16));
  return v;
}
function encodeEnv(
  bytes: Uint8Array,
  o: number,
  k: Kind,
  e: Envelope,
  old?: Envelope
) {
  if (!old || old.e !== e.e) bytes[o] = e.e;
  for (let i = 0; i < 8; i++) {
    const r = clamp(e.r[i]),
      l = i === e.e ? 0 : clamp(e.l[i]);
    const prev = i === 0 ? 0 : e.l[i - 1];
    let rate =
      k === "DCO"
        ? Math.floor((r * 127) / 99)
        : Math.floor((r * 119) / 99) + (k === "DCW" ? 8 : 0);
    let level =
      k === "DCO"
        ? l + (l > 63 ? 4 : 0)
        : k === "DCA"
        ? l === 0
          ? 0
          : l + 28
        : Math.floor((l * 127) / 99);
    if (k !== "DCO" && l < prev) rate |= 128;
    if (i === e.s && i < e.e) level |= 128; // Keep unedited quantized and reserved values even within a changed envelope.
    const rateIndex = o + 1 + i * 2,
      levelIndex = rateIndex + 1;
    if (!old || old.r[i] !== e.r[i]) bytes[rateIndex] = rate;
    else if (
      k !== "DCO" &&
      (old.l[i] !== l || (i > 0 && old.l[i - 1] !== prev))
    )
      bytes[rateIndex] = (bytes[rateIndex] & 127) | (rate & 128);
    if (!old || old.l[i] !== l || (i === e.e && old.e !== e.e))
      bytes[levelIndex] = level;
    else if ((old.s === i) !== (e.s === i))
      bytes[levelIndex] = (bytes[levelIndex] & 127) | (level & 128);
  }
}
function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}
export function encode(
  p: Patch,
  base?: Uint8Array,
  old = base ? decode(base) : undefined
) {
  const b = base ? new Uint8Array(base) : new Uint8Array(128),
    diff = (...keys: (keyof Patch)[]) =>
      !old || keys.some((k) => p[k] !== old[k]);
  if (diff("mode", "oct")) b[0] = (b[0] & 240) | (p.oct << 2) | p.mode;
  if (diff("sign")) b[1] = p.sign;
  if (diff("fine"))
    b[2] = p.fine === 0 ? 0 : p.fine + Math.floor((p.fine - 1) / 15);
  if (diff("detOct", "detNote")) b[3] = p.detOct * 12 + p.detNote;
  if (diff("vwave")) b[4] = VIB[p.vwave];
  for (const [k, o] of [
    ["delay", 5],
    ["rate", 8],
    ["depth", 11],
  ] as const)
    if (diff(k)) {
      const v = curve(p[k], k);
      b[o] = p[k];
      b[o + 1] = v >> 8;
      b[o + 2] = v & 255;
    }
  p.lines.forEach((q, i) => {
    const o = 14 + i * 57,
      prior = old && old.lines[i];
    if (
      !prior ||
      q.w1 !== prior.w1 ||
      q.w2 !== prior.w2 ||
      (i === 0 && diff("mod"))
    ) {
      const res = q.w1 >= 6 ? q.w1 : q.w2 >= 6 ? q.w2 : 0;
      if (!prior || q.w1 !== prior.w1 || q.w2 !== prior.w2) {
        b[o] = (b[o] & 1) | (WC[q.w1] << 5) | (WC[q.w2] << 2) | (q.w2 ? 2 : 0);
        b[o + 1] = (b[o + 1] & 63) | (res ? (res - 5) << 6 : 0);
      }
      if (i === 0 && diff("mod"))
        b[o + 1] = (b[o + 1] & 199) | [0, 32, 24][p.mod];
    }
    for (const [k, j] of [
      ["DCA", 2],
      ["DCW", 4],
    ] as const)
      if (!prior || q[`${k}key`] !== prior[`${k}key`]) {
        const n = q[`${k}key`];
        b[o + j] = n;
        b[o + j + 1] = KF[k][n];
      }
    for (const k of kinds)
      if (!prior || !same(q[k], prior[k]))
        encodeEnv(b, o + offsets[k], k, q[k], prior?.[k]);
  });
  return b;
}
export function decode(b: Uint8Array) {
  const p = makePatch();
  p.mode = b[0] & 3;
  p.oct = clamp((b[0] >> 2) & 3, 0, 2);
  p.sign = b[1] & 1;
  p.fine = clamp((b[2] & 15) + 15 * (b[2] >> 4), 0, 60);
  p.detOct = clamp(Math.floor(b[3] / 12), 0, 3);
  p.detNote = b[3] % 12;
  p.vwave = Math.max(0, VIB.indexOf(b[4]));
  p.delay = clamp(b[5]);
  p.rate = clamp(b[8]);
  p.depth = clamp(b[11]);
  p.mod = ({ 32: 1, 24: 2 } as Record<number, number>)[b[15] & 56] || 0;
  p.lines.forEach((q, i) => {
    const o = 14 + i * 57,
      res = clamp((b[o + 1] >> 6) + 5, 6, 8),
      dw = (c: number) =>
        (({ 0: 1, 1: 2, 2: 3, 4: 4, 5: 5, 6: res } as Record<number, number>)[
          c
        ] || 1);
    q.w1 = dw(b[o] >> 5);
    q.w2 = b[o] & 2 ? dw((b[o] >> 2) & 7) : 0;
    q.DCAkey = clamp(b[o + 2], 0, 9);
    q.DCWkey = clamp(b[o + 4], 0, 9);
    for (const k of kinds) {
      const t = o + offsets[k],
        e: Envelope = { r: [], l: [], s: -1, e: clamp(b[t], 0, 7) };
      for (let j = 0; j < 8; j++) {
        const r = b[t + 1 + j * 2] & 127,
          v = b[t + 2 + j * 2],
          l = v & 127;
        if (v & 128 && j < e.e) e.s = j;
        e.r.push(
          clamp(
            Math.ceil(
              ((r - (k === "DCW" ? 8 : 0)) * 99) / (k === "DCO" ? 127 : 119)
            )
          )
        );
        e.l.push(
          j === e.e
            ? 0
            : clamp(
                k === "DCO"
                  ? l - (l >= 68 ? 4 : 0)
                  : k === "DCA"
                  ? l === 0
                    ? 0
                    : Math.max(0, l - 28)
                  : Math.ceil((l * 99) / 127)
              )
        );
      }
      q[k] = e;
    }
  });
  return p;
}
export function frame(b: Uint8Array, ch = 0) {
  if (b.length !== 128 || !Number.isInteger(ch) || ch < 0 || ch > 15)
    throw Error("Invalid CZ frame");
  return Uint8Array.from([
    240,
    68,
    0,
    0,
    112 + ch,
    32,
    96,
    ...Array.from(b).flatMap((n) => [n & 15, n >> 4]),
    247,
  ]);
}
export function parse(data: Uint8Array) {
  const results: Uint8Array[] = [];
  for (let i = 0; i < data.length; i++) {
    if (data[i] !== 240) continue;
    const end = data.indexOf(247, i + 1);
    if (end < 0) break;
    const a = Array.from(data.slice(i, end + 1)).filter(
      (x, j) => j === 0 || x < 248
    );
    i = end;
    if (a[1] !== 68 || a[2] !== 0 || a[3] !== 0 || (a[4] & 240) !== 112)
      continue;
    const start = a[5] === 32 && a[6] < 128 ? 7 : a[5] === 48 ? 6 : -1;
    if (start < 0 || a.length !== start + 257) continue;
    const payload = a.slice(start, -1);
    if (payload.some((n) => n > 15)) continue;
    results.push(
      Uint8Array.from(
        seq(128).map((j) => payload[2 * j] | (payload[2 * j + 1] << 4))
      )
    );
  }
  return results;
}

// CZ-101 current sound, channel 1. Web MIDI requires the closing EOX.
export function currentSoundRequest() {
  return [0xf0, 0x44, 0, 0, 0x70, 0x10, 0x60, 0x70, 0x31, 0xf7];
}
export function currentSoundReply(data: Uint8Array) {
  if (data.length !== 263 || data[4] !== 0x70 || data[5] !== 0x30) return;
  return parse(data)[0];
}
