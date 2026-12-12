import { HardwareButton, HardwareLabel } from "./Hardware";
import {
  readCurrent,
  cancelRead,
  useMidi,
  route,
  listen,
  enable,
  wire,
  midi,
} from "../store";
import { Channel } from "./Keyboard";
export function Settings() {
  const s = useMidi();
  return (
    <article>
      <h2>MIDI / SysEx</h2>
      <p>
        VIB PENDING · Vibrato edits wait for note release and sequencer stop.
        Connect MIDI IN to detect keys played on the CZ. Send manually to
        override.
      </p>
      <div className="tools">
        <HardwareButton onClick={enable}>Connect MIDI</HardwareButton>
        <HardwareLabel>
          Input
          <select value={s.input} onChange={(e) => listen(e.target.value)}>
            <option value="">None</option>
            {s.inputs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.id}
              </option>
            ))}
          </select>
        </HardwareLabel>
        <HardwareLabel>
          Output
          <select
            value={s.output}
            onChange={(e) => route(e.target.value, s.channel)}
          >
            <option value="">None</option>
            {s.outputs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.id}
              </option>
            ))}
          </select>
        </HardwareLabel>
        <Channel />
        <HardwareLabel>
          Live interval
          <select
            value={s.interval}
            onChange={(e) => {
              wire.scheduler.interval = +e.target.value;
              wire.scheduler.schedule();
              midi({ interval: +e.target.value });
              localStorage.setItem("interval", e.target.value);
            }}
          >
            {[125, 250, 500, 1000].map((n) => (
              <option key={n} value={n}>
                {n} ms
              </option>
            ))}
          </select>
        </HardwareLabel>
        <HardwareButton
          disabled={!s.output}
          onClick={() => {
            const n = s.oct + 12;
            wire.on(n, "test");
            setTimeout(() => wire.off(n, "test"), 500);
          }}
        >
          Test C
        </HardwareButton>
      </div>
      <div className="tools">
        <HardwareButton
          disabled={!s.input || !s.output || s.channel !== 0}
          onClick={s.reading ? cancelRead : readCurrent}
        >
          {s.reading ? "Cancel read" : "Read current patch"}
        </HardwareButton>
        Connect both MIDI directions on CH 1. Select the sound on the CZ first.
        Save after receiving.
      </div>
      <p>
        For reading, set MIDI BASIC · CH 01 · PROG CHANGE ENA · SOLO OFF ·
        PROTECT OFF. Restore protection afterwards.
      </p>
      <p className="caution" role="note">
        {s.output && "MIDI OUT selected · "}Memory Protect is a physical switch
        on the back of the CZ-101. If patch changes are ignored, set PROTECT to
        OFF while editing. Return it to ON when finished. The editor cannot read
        the switch position.
      </p>
      <p>
        Audio comes from the CZ-101. Play A W S E D F T G Y H U J K. A selected
        output does not confirm hardware reception.
      </p>
      <p>
        Held voices may ignore patch changes. Retrigger restarts virtual notes
        after SysEx and can cause audible cuts.
      </p>
      <p>
        Analog time is relative. Cutoff maps to DCW level. Pitch uses native
        units.
      </p>
      <h2>Monitor · Temporary buffer 0x60</h2>
      <pre>{s.log.join("\n") || "No MIDI traffic"}</pre>
    </article>
  );
}
