import { usePatch, edit } from "../store";
import { WAVES, seq } from "../lib/cz101/model";
import { Knob, Select } from "./Controls";
const paths = [
  "M0 20H100",
  "M0 37L49 3V37L99 3V37",
  "M0 37V3H25V37H50V3H75V37H100",
  "M0 37V3H11V37H50V3H61V37H100",
  "M0 20Q12 -13 25 20T50 20T75 20T100 20",
  "M0 37L36 3V37H63V3L100 37",
  ...seq(3).map((i) =>
    seq(101)
      .map(
        (x) =>
          (x ? "L" : "M") +
          x +
          " " +
          (20 - 18 * Math.sin((x * (i + 3) * Math.PI) / 50) * (1 - x / 115))
      )
      .join("")
  ),
];
export function Wave({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none">
      <path
        d={paths[n]}
        stroke="currentColor"
        strokeWidth="1.8"
        fill="none"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function LinePanel({ i }: { i: number }) {
  const q = usePatch((s) => s.tone.patch.lines[i]),
    mode = usePatch((s) => s.tone.patch.mode),
    active = i ? mode === 1 || mode === 3 : mode !== 1;
  return (
    <section>
      <h2 className={active ? "lit" : ""}>
        <button
          aria-pressed={active}
          title="Toggle line"
          onClick={() => edit((p) => (p.mode = active ? 1 - i : 3))}
        >
          ⏻
        </button>{" "}
        Line 0{i + 1}
        <button
          onClick={() => edit((p) => (p.lines[1 - i] = structuredClone(q)))}
        >
          Copy line → {2 - i}
        </button>
      </h2>
      <div className="row oscillators">
        {(["w1", "w2"] as const).map((k, j) => (
          <div className="wave" key={k}>
            <Wave n={q[k]} />
            <Select
              label={j ? "B" : "A"}
              value={q[k]}
              start={1 - j}
              options={WAVES.slice(1 - j)}
              set={(n) =>
                edit((p) => {
                  const l = p.lines[i];
                  l[k] = n;
                  if (l.w1 >= 6 && l.w2 >= 6) l[j ? "w1" : "w2"] = n;
                })
              }
            />
          </div>
        ))}
        {(["DCWkey", "DCAkey"] as const).map((k) => (
          <Knob
            key={k}
            label={k.slice(0, 3) + " KF"}
            value={q[k]}
            max={9}
            set={(n) => edit((p) => (p.lines[i][k] = n))}
          />
        ))}
      </div>
    </section>
  );
}
export function Structure() {
  const p = usePatch((s) => s.tone.patch);
  return (
    <div className="structure">
      <div className="row">
        <Select
          label="Line select"
          value={p.mode}
          options={["1", "2", "1 + 1′", "1 + 2′"]}
          set={(v) => edit((t) => (t.mode = v))}
        />
        <Select
          label="Octave"
          value={p.oct}
          options={["0", "+1", "−1"]}
          set={(v) => edit((t) => (t.oct = v))}
        />
      </div>
      <div className="row">
        <Select
          label="Detune"
          options={["+", "−"]}
          value={p.sign}
          set={(v) => edit((t) => (t.sign = v))}
        />
        {(["detOct", "detNote", "fine"] as const).map((k, j) => (
          <Knob
            key={k}
            label={["Oct", "Note", "Fine"][j]}
            value={p[k]}
            max={[3, 11, 60][j]}
            set={(v) => edit((t) => (t[k] = v))}
          />
        ))}
      </div>
    </div>
  );
}
export function Vibrato() {
  const p = usePatch((s) => s.tone.patch);
  return (
    <div className="row vibrato">
      <Select
        label="Vibrato"
        options={["1", "2", "3", "4"]}
        value={p.vwave}
        set={(v) => edit((t) => (t.vwave = v))}
      />
      {(["delay", "rate", "depth"] as const).map((k) => (
        <Knob
          key={k}
          label={k}
          value={p[k]}
          set={(v) => edit((t) => (t[k] = v))}
        />
      ))}
    </div>
  );
}
export function Routing() {
  const p = usePatch((s) => s.tone.patch);
  return (
    <div className="routing">
      <Select
        label="Line select"
        value={p.mode}
        options={["1", "2", "1 + 1′", "1 + 2′"]}
        set={(v) => edit((t) => (t.mode = v))}
      />
      <Select
        label="Modulation"
        options={["Off", "Ring", "Noise"]}
        value={p.mod}
        set={(v) => edit((t) => (t.mod = v))}
      />
    </div>
  );
}
export function Modulation() {
  const p = usePatch((s) => s.tone.patch);
  return (
    <div className="mod">
      <h2>Pitch modulation · Vibrato</h2>
      <Vibrato />
      <h2>Voice structure · Detune</h2>
      <Structure />
      <Routing />
      <p>
        Vibrato wave {p.vwave + 1} · Delay {p.delay} · Rate {p.rate} · Depth{" "}
        {p.depth}
      </p>
      <p>
        Use Line 1 + 1′ or 1 + 2′ for detuned voices. Ring and Noise share the
        modulation selector.
      </p>
    </div>
  );
}
