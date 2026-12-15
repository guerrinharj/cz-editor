import { useRef } from "react";
import { useEditor } from "./Editor";
import { clamp, type Kind, type Envelope } from "@cz/cz-core/model";
import { editAnalog, visualDuration, type Analog } from "@cz/cz-core/analog";
type Props = { env: Envelope; kind: Kind; set: (e: Envelope) => void };
export function HardwareEnvelope({
  env,
  kind,
  set,
  p,
  native,
}: { p: Analog | null; native: boolean } & Props) {
  const { begin, finish } = useEditor();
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
            set(editAnalog(d.env, kind, a));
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
                if (!p && !native) return;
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
