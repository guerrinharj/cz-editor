import { useInput } from "../lib/audio/input";
import { setRetrigger, useMidi } from "../store";
import { HardwareLabel, HardwareButton } from "@cz/ui/Hardware";

export function MotionMode() {
  const mode = useMidi((s) => s.motionMode),
    enabled = useMidi((s) => s.retrigger);
  const { monitoring, bridgeReady, analyser, buffer, fade } = useInput();
  return (
    <>
      <h2>Seamless Motion</h2>
      <div className="tools">
        {(["Classic", "Staggered", "Seamless"] as const).map((name) => (
          <HardwareButton
            key={name}
            aria-pressed={mode === name}
            onClick={() => setRetrigger(name !== "Classic", name)}
          >
            {name}
          </HardwareButton>
        ))}
        {mode === "Seamless" && (
          <>
            <HardwareLabel>
              Buffer · {buffer} ms
              <input
                type="range"
                aria-label="Buffer"
                min={100}
                max={300}
                step={10}
                value={buffer}
                onChange={(e) => useInput.setState({ buffer: +e.target.value })}
              />
            </HardwareLabel>
            <HardwareLabel>
              Crossfade · {fade} ms
              <input
                type="range"
                aria-label="Crossfade"
                min={10}
                max={80}
                step={5}
                value={fade}
                onChange={(e) => useInput.setState({ fade: +e.target.value })}
              />
            </HardwareLabel>
          </>
        )}
      </div>
      <p role="status">
        {mode === "Classic"
          ? enabled
            ? "Retrigger restarts all held notes together."
            : "Held notes may keep their original sound."
          : !enabled
            ? "Retrigger is off. Select this mode again to enable it."
            : mode === "Staggered"
              ? "After each patch update, restart held notes one at a time. Best for chords."
              : analyser && !bridgeReady
                ? "Audio processing unavailable. Retrigger paused."
                : !monitoring
                  ? "Connect audio and enable Monitor above. Retrigger paused."
                  : "Monitor blends buffered audio into the new sound. Disable direct monitoring on your interface."}
      </p>
      {mode !== "Classic" && (
        <p>
          Applies to notes played by the editor or sequencer. Use Live Send for
          motion. Minimum interval 250 ms.
        </p>
      )}
    </>
  );
}
