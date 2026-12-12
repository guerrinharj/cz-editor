// Original five-column type for the two-line LCD. One bit per dot, top first.
const columns: Record<string, number[]> = {
  A: [126, 9, 9, 9, 126],
  B: [127, 73, 73, 73, 54],
  C: [62, 65, 65, 65, 34],
  D: [127, 65, 65, 34, 28],
  E: [127, 73, 73, 73, 65],
  F: [127, 9, 9, 9, 1],
  G: [62, 65, 73, 73, 122],
  H: [127, 8, 8, 8, 127],
  I: [65, 65, 127, 65, 65],
  J: [32, 64, 65, 63, 1],
  K: [127, 8, 20, 34, 65],
  L: [127, 64, 64, 64, 64],
  M: [127, 2, 12, 2, 127],
  N: [127, 4, 8, 16, 127],
  O: [62, 65, 65, 65, 62],
  P: [127, 9, 9, 9, 6],
  Q: [62, 65, 81, 33, 94],
  R: [127, 9, 25, 41, 70],
  S: [38, 73, 73, 73, 50],
  T: [1, 1, 127, 1, 1],
  U: [63, 64, 64, 64, 63],
  V: [31, 32, 64, 32, 31],
  W: [63, 64, 56, 64, 63],
  X: [99, 20, 8, 20, 99],
  Y: [3, 4, 120, 4, 3],
  Z: [97, 81, 73, 69, 67],
  0: [62, 81, 73, 69, 62],
  1: [0, 66, 127, 64, 0],
  2: [66, 97, 81, 73, 70],
  3: [34, 65, 73, 73, 54],
  4: [24, 20, 18, 127, 16],
  5: [39, 69, 69, 69, 57],
  6: [60, 74, 73, 73, 48],
  7: [1, 113, 9, 5, 3],
  8: [54, 73, 73, 73, 54],
  9: [6, 73, 73, 41, 30],
  " ": [],
  "-": [8, 8, 8, 8, 8],
  "+": [8, 8, 62, 8, 8],
  ".": [0, 96, 96],
  "/": [32, 16, 8, 4, 2],
  _: [64, 64, 64, 64, 64],
  "#": [20, 127, 20, 127, 20],
  ":": [0, 54, 54],
  "'": [0, 3],
  "?": [2, 1, 81, 9, 6],
};
export function matrixPath(text: string) {
  const glyphs = Array.from(
    text
      .normalize("NFD")
      .replace(/\p{Mark}/gu, "")
      .toUpperCase(),
  );
  return glyphs
    .map((g, i) =>
      (columns[g] ?? columns["?"])
        .map((column, x) => {
          let path = "";
          for (let y = 0; y < 7; y++)
            if (column & (1 << y))
              path += "M" + (i * 6 + x) + " " + y + "h.84v.84h-.84Z";
          return path;
        })
        .join(""),
    )
    .join("");
}
export function Matrix({ text }: { text: string }) {
  return (
    <svg
      className="matrix"
      aria-hidden="true"
      viewBox="0 0 119 7"
      preserveAspectRatio="xMinYMid meet"
    >
      <path d={matrixPath(text.slice(0, 20))} fill="currentColor" />
    </svg>
  );
}
