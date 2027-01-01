import { useInput } from "../lib/audio/input";
import { HardwareLCD } from "@cz/ui/Hardware";
import { useEffect, useRef, useState, useMemo, type PointerEvent } from "react";
import { virtual, usePatch, useMidi, edit, begin, finish } from "../store";
import { clamp } from "@cz/cz-core/model";
import { scopePath } from "@cz/cz-core/scope";
import { controlsFor, editAnalog } from "@cz/cz-core/analog";

export function Scope() {
  const tone = usePatch((s) => s.tone),
    p = usePatch((s) => s.moving ?? s.tone.patch);
  const input = useInput((s) => s.analyser);
  const awaitingGesture = useInput((s) => s.awaitingGesture);
  const active = useMidi(
    (s) => s.virtual && (s.local.length > 0 || s.external.length > 0),
  );
  const [live, setLive] = useState(false);
  const trace = useRef<SVGPathElement>(null);
  const path = useMemo(() => (live ? "" : scopePath(p)), [p, live]);
  useEffect(() => {
    if (!input && !active && !live) return;
    const samples = new Float32Array(2048);
    const timer = setInterval(() => {
      if (input) input.getFloatTimeDomainData(samples);
      else if (!useMidi.getState().virtual || !virtual.waveform(samples)) {
        setLive(false);
        return;
      }
      let peak = 0,
        start = 0;
      for (let i = 0; i < samples.length; i++) {
        peak = Math.max(peak, Math.abs(samples[i]));
        if (
          !start &&
          i > 0 &&
          i < 1024 &&
          samples[i - 1] < 0 &&
          samples[i] >= 0
        )
          start = i;
      }
      if (!input && !active && peak < 0.00001) {
        setLive(false);
        return;
      }
      if (!live) {
        setLive(true);
        return;
      }
      const scale = 46 / Math.max(0.08, peak);
      let d = "";
      for (let i = 0; i <= 960; i += 3)
        d +=
          (i ? "L" : "M") +
          i +
          " " +
          (50 - scale * samples[start + i]).toFixed(1);
      trace.current?.setAttribute("d", d);
    }, 40);
    return () => clearInterval(timer);
  }, [active, live, input]);
  const tx = useMidi((s) => s.tx),
    waiting = useMidi((s) => s.vibPending);
  const [tool, choose] = useState("Vibrato");
  const index = p.mode === 1 ? 1 : p.mode === 3 && tool === "DCW 2" ? 1 : 0;
  const filter = controlsFor(p.lines[index].DCW, "DCW");
  const isFilter = tool.startsWith("DCW");
  const hint = isFilter
    ? "X cutoff · Y amount"
    : tool === "Vibrato"
      ? "X rate · Y depth"
      : p.mod === 1 && p.mode < 2
        ? "Ring · select dual lines"
        : "Off   /   Ring   /   Noise";
  const point =
    tool === "Mod"
      ? null
      : isFilter
        ? [filter.cut, filter.amount]
        : [p.rate, p.depth];
  function draw(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = clamp((99 * (e.clientX - box.left)) / box.width),
      y = clamp((99 * (box.bottom - e.clientY)) / box.height);
    edit((t) => {
      if (isFilter) {
        t.lines[index].DCW = editAnalog(t.lines[index].DCW, "DCW", {
          cut: x,
          amount: y,
        });
      } else if (tool === "Vibrato") {
        t.rate = x;
        t.depth = y;
      } else t.mod = Math.min(2, Math.floor(x / 33));
    });
  }
  return (
    <HardwareLCD className="scope">
      <div>
        <strong>{tone.name}</strong>
        <small>
          {awaitingGesture
            ? "TAP TO RESUME AUDIO"
            : waiting
              ? "VIB PENDING"
              : live
                ? input
                  ? "CZ · IN"
                  : "VIRTUAL · OUT"
                : "PREVIEW · TX " + tx}
        </small>
      </div>
      <svg
        role="img"
        aria-label="Synth waveform preview"
        viewBox="0 0 960 100"
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          begin();
          e.currentTarget.setPointerCapture(e.pointerId);
          draw(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) draw(e);
        }}
        onLostPointerCapture={finish}
      >
        <title>
          {live
            ? input
              ? "CZ audio input"
              : "Virtual audio"
            : "Estimated single note"}{" "}
          · {hint}
        </title>
        <path d="M0 50H960" stroke="var(--lcd-ink)" strokeDasharray="4 6" />
        <path
          ref={trace}
          d={path}
          stroke="currentColor"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          fill="none"
        />
        {tool === "Mod" ? (
          <g pointerEvents="none">
            <rect
              x={320 * p.mod}
              y="0"
              width="320"
              height="100"
              fill="var(--lcd-ink)"
              opacity=".12"
            />
            <path
              d="M320 0V100 M640 0V100"
              stroke="var(--lcd-ink)"
              strokeDasharray="5 5"
            />
          </g>
        ) : (
          point && (
            <g
              pointerEvents="none"
              transform={`translate(${(point[0] * 960) / 99} ${
                100 - (point[1] * 100) / 99
              })`}
            >
              <path
                d="M-960 0H960 M0 -100V100"
                stroke="var(--lcd-ink)"
                strokeDasharray="3 4"
                vectorEffect="non-scaling-stroke"
                opacity=".55"
              />
              <ellipse rx="9" ry="5" fill="var(--lcd-ink)" />
            </g>
          )
        )}
      </svg>
      <div>
        <select
          aria-label="Wave gesture"
          value={isFilter ? "DCW " + (index + 1) : tool}
          onChange={(e) => choose(e.target.value)}
        >
          <option>Vibrato</option>
          {p.mode !== 1 && <option>DCW 1</option>}
          {(p.mode === 1 || p.mode === 3) && <option>DCW 2</option>}
          <option>Mod</option>
        </select>
        <small>{hint}</small>
      </div>
    </HardwareLCD>
  );
}
