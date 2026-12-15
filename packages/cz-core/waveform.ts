// Normalized, schematic DCO cycles. These do not model the time-varying DCW.
export function sampleWave(wave: number, t: number): number {
  switch (wave) {
    case 0:
      return 0;
    case 1:
      return 2 * t - 1;
    case 2:
      return t < 0.5 ? 1 : -1;
    case 3:
      return t < 0.22 ? 1 : -1;
    case 4:
      return Math.sin(4 * Math.PI * t);
    case 5:
      return t < 0.36
        ? (2 * t) / 0.36 - 1
        : t < 0.63
        ? -1
        : 1 - (2 * (t - 0.63)) / 0.37;
    default: {
      const envelope = [
        1 - t,
        1 - Math.abs(2 * t - 1),
        Math.min(1, t * 4, (1 - t) * 4),
      ][wave - 6];
      return Math.sin(12 * Math.PI * t) * envelope;
    }
  }
}
// Scale only the display so that the full two-wave range fits the viewport.
export function wavePath(a: number, b = 0) {
  const points = [];
  for (let x = 0; x <= 400; x++) {
    const t = (x % 400) / 400;
    const y = (sampleWave(a, t) + sampleWave(b, t)) / (b ? 2 : 1);
    points.push((x ? "L" : "M") + x + " " + (20 - 17 * y).toFixed(2));
  }
  return points.join("");
}
