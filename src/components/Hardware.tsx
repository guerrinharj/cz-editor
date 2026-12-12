import type { ComponentPropsWithoutRef } from "react";
export function HardwareLED({ lit }: { lit: boolean }) {
  return <span aria-hidden="true" className="lamp" data-lit={lit} />;
}
type KeyProps = ComponentPropsWithoutRef<"button"> & { indicator?: boolean };
export function HardwareButton({
  children,
  indicator,
  className = "",
  ...rest
}: KeyProps) {
  const lit = indicator ?? rest["aria-pressed"];
  return (
    <button type="button" className={"cap " + className} {...rest}>
      {lit !== undefined && (
        <HardwareLED lit={lit === true || lit === "true"} />
      )}
      {children}
    </button>
  );
}
export function HardwareLabel(props: ComponentPropsWithoutRef<"label">) {
  return <label {...props} />;
}
export function HardwarePanel(props: ComponentPropsWithoutRef<"section">) {
  return <section {...props} />;
}
export function HardwareLCD({
  className = "",
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return <div className={"lcd " + className} {...props} />;
}
export function HardwareSlider(
  props: Omit<ComponentPropsWithoutRef<"input">, "type">,
) {
  return <input {...props} type="range" />;
}

// The two printed reference diagrams on the top rail. No extra MIDI controls.
export function PanelDiagrams() {
  return (
    <svg className="diagrams" viewBox="0 0 210 34" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth=".75">
        <rect x="1" y="1" width="96" height="21" />
        <rect x="104" y="1" width="105" height="21" />
        <path d="M25 1v21 M49 1v21 M73 1v21" />
        <path
          stroke="var(--gold)"
          d="M4 17l5-12 9 12 4-8M28 17L45 5v12M52 17V5l17 12 M76 17V5h9v12h9M108 18l12-13 15 8 19-5 17 4h17l17 6"
        />
      </g>
      <g
        textAnchor="middle"
        fill="var(--mark)"
        fontSize="7.5"
        letterSpacing=".35"
      >
        <text x="49" y="32">
          VIBRATO WAVE
        </text>
        <text x="156" y="32">
          ENVELOPE
        </text>
      </g>
    </svg>
  );
}
