import { HardwareButton, HardwarePanel } from "./Hardware";
import { useState, useRef } from "react";
import {
  type Kind,
  type Envelope,
  kinds,
  clamp,
  seq,
  makePatch,
} from "../lib/cz101/model";
import {
  type Analog,
  analogParams,
  nativeAnalog,
  simplifiedParams,
  visualDuration,
} from "../lib/cz101/analog";
import { turn, usePatch, useUI, edit, begin, finish } from "../store";
import { HardwareKnob, HardwareSelector, NumericInput } from "./Controls";
type Props = { env: Envelope; kind: Kind; set: (e: Envelope) => void };
export function HardwareEnvelope({
  env,
  kind,
  set,
  p,
}: { p: Analog | null } & Props) {
  const drag = useRef<{
    i: number;
    x: number;
    env: Envelope;
    p: Analog | null;
  } | null>(null);
  const levels = p
    ? [p.cut, p.amount + p.peak + p.cut, p.cut + p.s, p.cut + p.s, p.cut]
    : [0, ...env.l];
  const widths = p
    ? [
        visualDuration(p.a, levels[1] - p.cut),
        visualDuration(p.d, levels[1] - levels[2]),
        48,
        visualDuration(p.r, p.s),
      ]
    : env.r.map((r) => 100 - r + 40);
  const total = widths.reduce((a, b) => a + b);
  const points = levels.map((v, i) => [
    4 + (92 * widths.slice(0, i).reduce((a, b) => a + b, 0)) / total,
    89 - v * 0.79,
  ]);
  const path = points.slice(0, p ? 5 : env.e + 2).join(" ");
  return (
    <div className="graph">
      <div className="scale" aria-hidden="true">
        <span>99</span>
        <span>50</span>
        <span>0</span>
      </div>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        onLostPointerCapture={() => {
          finish();
          drag.current = null;
        }}
        onPointerMove={(event) => {
          const d = drag.current;
          if (!d) return;
          const box = event.currentTarget.getBoundingClientRect(),
            delta = ((event.clientX - d.x) * 150) / box.width,
            v = clamp(
              (89 - ((event.clientY - box.top) * 100) / box.height) / 0.79,
            );
          const i = d.i;
          if (d.p) {
            const a = { ...d.p };
            if (i === 1) {
              a.a += delta;
              if (kind === "DCW") a.amount = v - a.cut;
              else a.peak = v;
            }
            if (i === 2 || i === 3) {
              a.s = v - a.cut;
              if (i === 2) a.d += delta;
            }
            if (i === 4) a.r += delta;
            if ((i === 0 || i === 4) && kind === "DCW") a.cut = v;
            set(nativeAnalog(a, kind));
          } else {
            const e = structuredClone(d.env);
            e.r[i - 1] = clamp(e.r[i - 1] - delta);
            if (i - 1 !== e.e) e.l[i - 1] = v;
            set(e);
          }
        }}
      >
        <polygon
          points={"4,89 " + path + " " + points[p ? 4 : env.e + 1][0] + ",89"}
          fill="currentColor"
          opacity=".1"
        />
        <polyline
          points={path}
          fill="none"
          stroke="currentColor"
          strokeWidth="var(--stroke)"
          vectorEffect="non-scaling-stroke"
        />
        {points.map(([x, y], i) =>
          !i && (!p || kind !== "DCW") ? null : (
            <ellipse
              key={i}
              cx={x}
              cy={y}
              rx="1"
              ry="2.4"
              stroke="currentColor"
              strokeWidth="var(--stroke)"
              vectorEffect="non-scaling-stroke"
              fill="var(--plot)"
              opacity={!p && i > env.e + 1 ? 0.4 : 1}
              onPointerDown={(event) => {
                if (!p && !useUI.getState().native) return;
                begin();
                drag.current = { i, x: event.clientX, p, env };
                event.currentTarget.ownerSVGElement!.setPointerCapture(
                  event.pointerId,
                );
              }}
            />
          ),
        )}
      </svg>
      {points.slice(1).map(([x], i) => (
        <small key={i} style={{ left: (p ? (x + points[i][0]) / 2 : x) + "%" }}>
          {p ? "ADSR"[i] : i + 1 + (env.s === i ? "S" : env.e === i ? "E" : "")}
        </small>
      ))}
    </div>
  );
}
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
  const [kind, choose] = useState<Kind>(i ? "DCA" : "DCW");
  const native = useUI((s) => s.native),
    env = usePatch((s) => (s.moving ?? s.tone.patch).lines[i][kind]);
  const p = native ? null : analogParams(env, kind),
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
      <HardwareEnvelope {...{ p, env, kind, set }} />
      {native ? (
        <Native {...{ env, kind, set }} />
      ) : p ? (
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
                    const params = analogParams(line[kind], kind);
                    if (params)
                      line[kind] = nativeAnalog(
                        { ...params, [k]: value },
                        kind,
                      );
                  },
                )
              }
            />
          ))}
        </div>
      ) : (
        <div className="warning">
          Custom envelope · ADSR replaces native stages. Undo available.{" "}
          <HardwareButton
            onClick={() => set(nativeAnalog(simplifiedParams(env, kind), kind))}
          >
            Convert to ADSR
          </HardwareButton>
        </div>
      )}
    </HardwarePanel>
  );
}
