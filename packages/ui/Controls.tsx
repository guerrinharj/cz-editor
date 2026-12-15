import { HardwareButton, HardwareLabel } from "./Hardware";
import { useRef, useEffect } from "react";

import { useEditor } from "./Editor";
import { clamp } from "@cz/cz-core/model";
interface Numeric {
  label: string;
  value: number;
  set: (n: number) => void;
  max?: number;
  reset?: number;
  disabled?: boolean;
}
export function NumericInput({
  label,
  value,
  set,
  max = 99,
  disabled,
}: Numeric) {
  return (
    <input
      type="number"
      min={0}
      max={max}
      aria-label={label}
      value={value}
      disabled={disabled}
      onFocus={(e) => {
        e.target.select();
      }}
      onChange={(e) => set(clamp(+e.target.value, 0, max))}
    />
  );
}
export function HardwareKnob({
  label,
  value,
  set,
  max = 99,
  reset = 0,
}: Numeric) {
  const { begin, finish } = useEditor();
  const drag = useRef({ y: 0, value: 0 }),
    ref = useRef<HTMLDivElement>(null);
  function update(n: number) {
    set(clamp(n, 0, max));
  }
  useEffect(() => {
    const el = ref.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      set(
        clamp(
          value - Math.sign(e.deltaY) * (e.shiftKey || max < 20 ? 1 : 3),
          0,
          max,
        ),
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [value, max, set]);

  return (
    <div
      className="control"
      title={
        label +
        " · Drag ↑↓ / scroll / arrows · Shift fine · Double click resets to " +
        reset
      }
    >
      <div
        ref={ref}
        className="knob"
        aria-orientation="vertical"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.currentTarget.focus({ preventScroll: true });
          if (e.button !== 0) return;
          begin();
          drag.current = { y: e.clientY, value };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            update(
              drag.current.value +
                (drag.current.y - e.clientY) *
                  (e.shiftKey ? 0.1 : Math.max(0.16, max / 130)),
            );
        }}
        onLostPointerCapture={finish}
        onDoubleClick={() => update(reset)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 1 : 2;
          const v: Record<string, number> = {
            ArrowUp: value + step,
            ArrowRight: value + step,
            ArrowDown: value - step,
            ArrowLeft: value - step,
            Home: 0,
            End: max,
          };
          if (e.key in v) {
            e.preventDefault();
            update(v[e.key]);
          }
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 48 48">
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              d={i % 5 ? "M24 1v2.5" : "M24 0v4"}
              transform={"rotate(" + (i * 27 - 135) + " 24 24)"}
              stroke="currentColor"
              strokeWidth={i % 5 ? 1.2 : 2}
            />
          ))}
        </svg>
        <i aria-hidden="true">
          <b
            style={{
              transform: "rotate(" + ((value / max) * 270 - 135) + "deg)",
            }}
          />
        </i>
      </div>
      <span className="legend">{label}</span>
      <NumericInput {...{ label, value, set, max }} />
    </div>
  );
}
export function HardwareSelector({
  label,
  value,
  set,
  options,
  start = 0,
}: Numeric & { options: string[]; start?: number }) {
  return (
    <HardwareLabel>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => set(+e.target.value)}
      >
        {options.map((o, i) => (
          <option key={i} value={i + start}>
            {o}
          </option>
        ))}
      </select>
    </HardwareLabel>
  );
}
export function HardwareToggle({
  disabled,
  label,
  on,
  set,
}: {
  label: string;
  disabled?: boolean;
  on: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <HardwareButton
      disabled={disabled}
      aria-pressed={on}
      onClick={() => set(!on)}
    >
      {label}
    </HardwareButton>
  );
}
