import { useEffect, useState } from "react";
import {
  monitor,
  startInput,
  disconnectInput,
  selectMono,
  useInput,
} from "../lib/audio/input";
import { HardwareButton, HardwareLabel } from "@cz/ui/Hardware";

export function AudioInput() {
  const {
    awaitingGesture,
    channels,
    mono,
    pending,
    analyser,
    device,
    monitoring,
    level,
    error,
  } = useInput();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    let alive = true;
    async function refresh() {
      const list = await media.enumerateDevices().catch(() => []);
      if (alive)
        setDevices(list.filter((d) => d.kind === "audioinput" && d.deviceId));
    }
    void refresh();
    media.addEventListener("devicechange", refresh);
    return () => {
      alive = false;
      media.removeEventListener("devicechange", refresh);
    };
  }, [analyser]);
  return (
    <>
      <h2>CZ audio input</h2>
      <p>
        Connect CZ audio out to your interface’s line input. Allow microphone
        access to see devices and the waveform. Use headphones before enabling
        Monitor. Select the interface channel carrying the CZ to hear it in both
        ears.
      </p>
      <div className="tools">
        <HardwareLabel>
          Audio device
          <select
            disabled={pending}
            value={device}
            style={{ maxWidth: "min(65vw, 280px)" }}
            onChange={(e) => {
              const id = e.target.value;
              if (analyser) void startInput(id);
              else useInput.setState({ device: id });
            }}
          >
            <option value="">System default</option>
            {device && !devices.some((d) => d.deviceId === device) && (
              <option value={device}>Saved interface</option>
            )}
            {devices.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || "Input " + (i + 1)}
              </option>
            ))}
          </select>
        </HardwareLabel>
        <HardwareButton
          onClick={() =>
            pending || analyser ? disconnectInput() : void startInput(device)
          }
        >
          {pending
            ? "Cancel audio"
            : analyser
              ? "Disconnect audio"
              : "Connect audio"}
        </HardwareButton>
        {analyser && (
          <HardwareLabel>
            Mono channel
            <select
              aria-label="Mono channel"
              value={mono}
              onChange={(e) => selectMono(+e.target.value)}
            >
              {Array.from({ length: channels }, (_, i) => (
                <option key={i} value={i}>
                  Input {i + 1}
                </option>
              ))}
            </select>
          </HardwareLabel>
        )}
        <HardwareButton
          disabled={!analyser}
          aria-pressed={monitoring}
          onClick={() => monitor(!monitoring)}
        >
          Monitor
        </HardwareButton>
        <HardwareLabel>
          Monitor level · {level}%
          <input
            type="range"
            aria-label="Monitor level"
            min={0}
            max={100}
            value={level}
            disabled={!analyser}
            onChange={(e) => monitor(monitoring, +e.target.value)}
          />
        </HardwareLabel>
      </div>
      {awaitingGesture && (
        <p role="status">
          Click anywhere in the editor to resume browser audio.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
