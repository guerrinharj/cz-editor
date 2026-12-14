import { curve, encode, frame } from "../cz101/codec";
import type { Patch } from "../cz101/model";

// The v6 file format stores computed vibrato words MSB first. CZ hardware
// expects the low byte first (see RHODES and Edisyn CasioCZ.java, PVDLV,
// PVSV and PVDV). Adapt only recognized v6 words on a private transmit copy.
// Never reinterpret an imported device's nonstandard quantization.
export function czFrame(patch: Patch, base?: Uint8Array, channel = 0) {
  const data = encode(patch, base);
  for (const [name, index] of [
    ["delay", 5],
    ["rate", 8],
    ["depth", 11],
  ] as const) {
    const value = curve(patch[name], name);
    if (
      data[index] === patch[name] &&
      data[index + 1] === value >> 8 &&
      data[index + 2] === (value & 255)
    ) {
      data[index + 1] = value & 255;
      data[index + 2] = value >> 8;
    }
  }
  return frame(data, channel);
}
