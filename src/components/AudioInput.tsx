import { useEffect, useState } from "react";
import { monitor, startInput, stopInput, useInput } from "../lib/audio/input";
import { HardwareButton, HardwareLabel } from "./Hardware";

export function AudioInput() {
  const { pending, analyser, device, monitoring, level, error } = useInput();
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
        Monitor.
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
            {devices.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || "Input " + (i + 1)}
              </option>
            ))}
          </select>
        </HardwareLabel>
        <HardwareButton
          onClick={() =>
            pending || analyser ? stopInput() : void startInput(device)
          }
        >
          {pending
            ? "Cancel audio"
            : analyser
              ? "Disconnect audio"
              : "Connect audio"}
        </HardwareButton>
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
      {error && <p role="alert">{error}</p>}
    </>
  );
}
