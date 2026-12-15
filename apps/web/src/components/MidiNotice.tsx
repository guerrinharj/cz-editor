import { useState } from "react";
import { source, useMidi } from "../store";
import { HardwareButton } from "@cz/ui/Hardware";

export function MidiNotice() {
  const output = useMidi((s) => s.output);
  const virtual = useMidi((s) => s.virtual);
  const input = useMidi((s) => !!s.input);
  const name = useMidi((s) => s.outputs.find((p) => p.id === s.output)?.name);
  if (!output) return null;
  return (
    <PortNotice
      key={JSON.stringify([output, virtual, virtual && input])}
      name={name || output}
      virtual={virtual}
    />
  );
}

function PortNotice({ name, virtual }: { name: string; virtual: boolean }) {
  const [dismissed, dismiss] = useState(false);
  const live = useMidi((s) => s.live);
  if (dismissed) return null;
  return (
    <aside className="midiNotice" aria-label="MIDI setup">
      <div role="status">
        <strong>MIDI OUT · {name}</strong>
        <p>
          {virtual
            ? live
              ? "Virtual is active. Switching to Hardware sends the current patch to the CZ temporary buffer."
              : "Virtual is active. Switch to Hardware to play the CZ. Live Send is off."
            : "Hardware is active. Monitor the CZ audio output. Use Send to load the current patch into its temporary buffer."}
        </p>
        <p>
          For SysEx editing, set the rear <b>Memory Protect</b> switch to{" "}
          <b>OFF</b> if needed. Return it to <b>ON</b> afterwards.
        </p>
      </div>
      <div className="tools">
        {virtual && (
          <HardwareButton onClick={() => source(false)}>
            Switch to Hardware
          </HardwareButton>
        )}
        <HardwareButton onClick={() => dismiss(true)}>Dismiss</HardwareButton>
      </div>
    </aside>
  );
}
