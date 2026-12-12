import { useRef, useEffect } from "react";
import { begin, finish } from "../store";
import { clamp } from "../lib/cz101/model";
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
export function Knob({ label, value, set, max = 99, reset = 0 }: Numeric) {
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
          max
        )
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [value, max, set]);
  const angle = (value / max) * 270;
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
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.currentTarget.focus();
          begin();
          drag.current = { y: e.clientY, value };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            update(
              drag.current.value +
                (drag.current.y - e.clientY) *
                  (e.shiftKey ? 0.1 : Math.max(0.16, max / 130))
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
        <svg viewBox="0 0 50 50">
          {["#555861", "currentColor"].map((stroke, i) => (
            <circle
              key={stroke}
              cx="25"
              cy="25"
              r="23"
              transform="rotate(135 25 25)"
              fill="none"
              stroke={stroke}
              strokeWidth="2"
              pathLength="360"
              strokeDasharray={String(i ? angle : 270) + " 360"}
            />
          ))}
        </svg>
        <i style={{ transform: "rotate(" + (angle - 135) + "deg)" }} />
      </div>
      <span>{label}</span>
      <NumericInput {...{ label, value, set, max }} />
    </div>
  );
}
export function Select({
  label,
  value,
  set,
  options,
  start = 0,
}: Numeric & { options: string[]; start?: number }) {
  return (
    <label>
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
    </label>
  );
}
export function Toggle({
  label,
  on,
  set,
}: {
  label: string;
  on: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <button aria-pressed={on} onClick={() => set(!on)}>
      {label}
    </button>
  );
}
