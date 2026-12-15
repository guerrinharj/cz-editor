import { HardwareEnvelope } from "./Envelope";
import { HardwareButton, HardwarePanel } from "./Hardware";
import { useState } from "react";
import {
  type Kind,
  type Envelope,
  kinds,
  seq,
  makePatch,
} from "@cz/cz-core/model";
import {
  type Analog,
  analogParams,
  controlsFor,
  editAnalog,
} from "@cz/cz-core/analog";
import { useEditor } from "./Editor";
import { HardwareKnob, HardwareSelector, NumericInput } from "./Controls";
type Props = { env: Envelope; kind: Kind; set: (e: Envelope) => void };
function Native({ env, set, kind }: Props) {
  function update(fn: (e: Envelope) => void) {
    const e = structuredClone(env);
    fn(e);
    set(e);
  }
  return (
    <div className="native">
      <div className="row">
        <HardwareSelector
          label="Sustain"
          start={-1}
          options={["—", ...seq(env.e).map((i) => String(i + 1))]}
          value={env.s}
          set={(v) => update((e) => (e.s = v))}
        />
        <HardwareSelector
          label="End"
          options={seq(8).map((i) => String(i + 1))}
          value={env.e}
          set={(v) =>
            update((e) => {
              e.e = v;
              e.l[v] = 0;
              if (e.s >= v) e.s = -1;
            })
          }
        />
      </div>
      {(["r", "l"] as const).map((k) => (
        <div key={k}>
          {k === "r" ? "Rate" : "Level"}
          {seq(8).map((i) => (
            <NumericInput
              key={i}
              label={kind + " " + (k === "r" ? "Rate " : "Level ") + (i + 1)}
              value={env[k][i]}
              disabled={k === "l" && i === env.e}
              set={(v) => update((e) => (e[k][i] = v))}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
export function EnvelopePanel({ i, large }: { i: number; large: boolean }) {
  const { useUI, usePatch, edit, turn } = useEditor();
  const [kind, choose] = useState<Kind>(i ? "DCA" : "DCW");
  const native = useUI((s) => s.native),
    env = usePatch((s) => (s.moving ?? s.tone.patch).lines[i][kind]);
  const p = controlsFor(env, kind),
    set = (e: Envelope) => edit((t) => (t.lines[i][kind] = e));
  const fields: Partial<Record<keyof Analog, string>> = {
    ...(kind === "DCW" ? { cut: "Cutoff", amount: "Env amt" } : {}),
    a: "Attack",
    d: "Decay",
    s: "Sustain",
    r: "Release",
    ...(kind !== "DCW" ? { peak: kind === "DCA" ? "Level" : "Amount" } : {}),
  };
  const init = analogParams(makePatch().lines[0][kind], kind)!;
  return (
    <HardwarePanel
      className={"env " + kind}
      aria-label={"Line " + (i + 1) + " envelope"}
    >
      {large && <h2>Line 0{i + 1}</h2>}
      <div className="tabs">
        {kinds.map((k, j) => (
          <HardwareButton
            key={k}
            aria-pressed={k === kind}
            onClick={() => choose(k)}
          >
            <small>
              {k} {i + 1}
            </small>{" "}
            {["Pitch", "Filter", "Amp"][j]}
          </HardwareButton>
        ))}
        <HardwareButton
          title="Copy envelope"
          onClick={() =>
            edit((t) => (t.lines[1 - i][kind] = structuredClone(env)))
          }
        >
          Copy → {2 - i}
        </HardwareButton>
      </div>
      <HardwareEnvelope
        native={native}
        {...{ env, kind, set }}
        p={native ? null : p}
      />
      {native ? (
        <Native {...{ env, kind, set }} />
      ) : (
        <div className="row params">
          {(Object.keys(fields) as (keyof Analog)[]).map((k) => (
            <HardwareKnob
              key={k}
              label={fields[k]!}
              reset={init[k]}
              value={p[k]}
              set={(n) =>
                turn(
                  "Line " + (i + 1) + " · " + kind + " · " + fields[k],
                  n,
                  (patch, value) => {
                    const line = patch.lines[i];
                    line[kind] = editAnalog(line[kind], kind, { [k]: value });
                  },
                )
              }
            />
          ))}
        </div>
      )}
    </HardwarePanel>
  );
}
