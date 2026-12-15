import { HardwareButton, HardwarePanel } from "./Hardware";
import { useEditor } from "./Editor";
import { WAVES } from "@cz/cz-core/model";
import { HardwareKnob, HardwareSelector } from "./Controls";
import { WaveResult, paths } from "./Waves";
export function LinePanel({ i }: { i: number }) {
  const { usePatch, edit, turn } = useEditor();
  const q = usePatch((s) => (s.moving ?? s.tone.patch).lines[i]),
    mode = usePatch((s) => (s.moving ?? s.tone.patch).mode),
    active = i ? mode === 1 || mode === 3 : mode !== 1;
  return (
    <HardwarePanel>
      <h2 className={active ? "lit" : ""}>
        <HardwareButton
          aria-pressed={active}
          title="Toggle line"
          onClick={() => edit((p) => (p.mode = active ? 1 - i : 3))}
        >
          Line {i + 1}
        </HardwareButton>{" "}
        <span className="sectionPrint">DCO {i + 1} &nbsp; Wave form</span>
        <HardwareButton
          onClick={() => edit((p) => (p.lines[1 - i] = structuredClone(q)))}
        >
          Copy line → {2 - i}
        </HardwareButton>
      </h2>
      <div className="row oscillators">
        <div className="wave">
          <WaveResult a={q.w1} b={q.w2} />
          <div className="waveSlots">
            {(["w1", "w2"] as const).map((k, j) => (
              <div key={k}>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 400 40"
                  preserveAspectRatio="none"
                >
                  <path
                    d={paths[q[k]]}
                    stroke="currentColor"
                    strokeWidth="1.5"
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <HardwareSelector
                  label={j ? "B" : "A"}
                  value={q[k]}
                  start={1 - j}
                  options={WAVES.slice(
                    1 - j,
                    (j ? q.w1 : q.w2) >= 6 && q[k] < 6 ? 6 : undefined,
                  )}
                  set={(n) =>
                    edit((p) => {
                      const l = p.lines[i];
                      l[k] = n;
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
        {(["DCWkey", "DCAkey"] as const).map((k) => (
          <HardwareKnob
            key={k}
            label={k.slice(0, 3) + " KF"}
            value={q[k]}
            max={9}
            set={(n) =>
              turn(
                "Line " + (i + 1) + " · " + k,
                n,
                (p, v) => (p.lines[i][k] = v),
              )
            }
          />
        ))}
      </div>
    </HardwarePanel>
  );
}
export function Structure() {
  const { usePatch, edit, turn } = useEditor();
  const p = usePatch((s) => s.moving ?? s.tone.patch);
  return (
    <div className="structure">
      <h2>Line select / Detune</h2>
      <div className="row">
        <HardwareSelector
          label="Line select"
          value={p.mode}
          options={["1", "2", "1 + 1′", "1 + 2′"]}
          set={(v) => edit((t) => (t.mode = v))}
        />
        <HardwareSelector
          label="Octave"
          value={p.oct}
          options={["0", "+1", "−1"]}
          set={(v) => edit((t) => (t.oct = v))}
        />
      </div>
      <div className="row">
        <HardwareSelector
          label="Detune"
          options={["+", "−"]}
          value={p.sign}
          set={(v) => edit((t) => (t.sign = v))}
        />
        {(["detOct", "detNote", "fine"] as const).map((k, j) => (
          <HardwareKnob
            key={k}
            label={["Oct", "Note", "Fine"][j]}
            value={p[k]}
            max={[3, 11, 60][j]}
            set={(v) => turn(k, v, (t, n) => (t[k] = n))}
          />
        ))}
      </div>
    </div>
  );
}
export function Vibrato() {
  const { usePatch, edit, turn } = useEditor();
  const p = usePatch((s) => s.moving ?? s.tone.patch);
  return (
    <div className="row vibrato">
      <HardwareSelector
        label="Vibrato"
        options={["Triangle", "Saw ↑", "Saw ↓", "Square"]}
        value={p.vwave}
        set={(v) => edit((t) => (t.vwave = v))}
      />
      {(["delay", "rate", "depth"] as const).map((k) => (
        <HardwareKnob
          key={k}
          label={k}
          value={p[k]}
          set={(v) => turn(k, v, (t, n) => (t[k] = n))}
        />
      ))}
    </div>
  );
}
export function Routing() {
  const { usePatch, edit } = useEditor();
  const p = usePatch((s) => s.moving ?? s.tone.patch);
  return (
    <div className="routing">
      <HardwareSelector
        label="Line select"
        value={p.mode}
        options={["1", "2", "1 + 1′", "1 + 2′"]}
        set={(v) => edit((t) => (t.mode = v))}
      />
      <HardwareSelector
        label="Modulation"
        options={["Off", "Ring", "Noise"]}
        value={p.mod}
        set={(v) => edit((t) => (t.mod = v))}
      />
    </div>
  );
}
export function Modulation() {
  const { useMidi, usePatch, send } = useEditor();
  const hardware = useMidi((s) => !s.virtual);
  const output = useMidi((s) => s.output);
  const pending = useMidi((s) => s.vibPending);
  const live = useMidi((s) => s.live);
  const reading = useMidi((s) => s.reading);
  const automated = usePatch(
    (s) =>
      !!s.moving &&
      (s.moving.depth !== s.tone.patch.depth ||
        s.moving.rate !== s.tone.patch.rate ||
        s.moving.delay !== s.tone.patch.delay),
  );
  const p = usePatch((s) => s.moving ?? s.tone.patch);
  return (
    <div className="mod">
      <h2>Pitch modulation · Vibrato</h2>
      <Vibrato />
      <p>
        {p.depth === 0
          ? "Depth is zero. Raise Depth to hear pitch modulation."
          : p.delay > 0
            ? "Hold the note through Delay, or set Delay to zero."
            : "Rate sets the vibrato speed. Depth sets the pitch range."}
      </p>
      {hardware && (
        <p role="status">
          {!output
            ? "Select MIDI Output in Settings."
            : automated
              ? "Vibrato motion plays in Virtual only."
              : pending
                ? "VIB PENDING · Stop playback, release keys and pedal, then play a new note."
                : !live
                  ? "Live Send is off. Send the patch to hear edits."
                  : "Play a new note after sending the patch."}
          {output && !automated && (pending || !live) && (
            <>
              {" "}
              <HardwareButton disabled={reading} onClick={() => send(true)}>
                Send patch now
              </HardwareButton>
            </>
          )}
        </p>
      )}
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
