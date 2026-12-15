import { HardwareButton } from "@cz/ui/Hardware";
import { WAVES, seq } from "@cz/cz-core/model";
import { useState } from "react";
import { wavePath } from "@cz/cz-core/waveform";
export const paths = seq(9).map((n) => wavePath(n));
const sums = seq(9).map((a) => seq(9).map((b) => wavePath(a, b)));
export function WaveResult({ a, b }: { a: number; b: number }) {
  const [sequence, setSequence] = useState(false);
  return (
    <>
      <div className="waveMode">
        <HardwareButton
          aria-pressed={!sequence}
          onClick={() => setSequence(false)}
        >
          Σ A + B
        </HardwareButton>
        <HardwareButton
          aria-pressed={sequence}
          onClick={() => setSequence(true)}
        >
          CZ A → B
        </HardwareButton>
      </div>
      {sequence ? (
        <Wave n={a} b={b} />
      ) : (
        <svg
          role="img"
          aria-label={"Sum · " + WAVES[a] + " + " + WAVES[b]}
          viewBox="0 0 400 40"
          preserveAspectRatio="none"
        >
          <title>Visual sum only · CZ plays alternating cycles</title>
          <path d="M0 20H400" stroke="var(--ruling)" strokeDasharray="4 4" />
          <path
            d={sums[a][b]}
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      <small>
        {sequence ? "CZ · Cycle sequence" : "Visual sum · Preview only"}
      </small>
    </>
  );
}
export function Wave({ n, b = 0 }: { n: number; b?: number }) {
  const description = b ? WAVES[n] + " → " + WAVES[b] : WAVES[n];
  return (
    <svg
      role="img"
      aria-label={description}
      viewBox="0 0 800 40"
      preserveAspectRatio="none"
    >
      <title>{description} · DCO cycle sequence, before DCW shaping</title>
      <path d="M0 20H800" stroke="var(--ruling)" strokeDasharray="2 3" />
      {[n, b || n].map((wave, i) => (
        <path
          key={i}
          transform={"translate(" + 400 * i + " 0)"}
          d={paths[wave]}
          stroke={i && b ? "var(--gold)" : "currentColor"}
          strokeWidth="1.8"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
