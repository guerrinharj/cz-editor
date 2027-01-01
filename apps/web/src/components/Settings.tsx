import { platform } from "../platform";
import { HardwareButton, HardwareLabel } from "@cz/ui/Hardware";
import {
  host,
  virtual,
  engine,
  readCurrent,
  cancelRead,
  useMidi,
  route,
  listen,
  enable,
  disconnectMidi,
  wire,
  midi,
} from "../store";
import { MotionMode } from "./MotionMode";
import { AudioInput } from "./AudioInput";
import { Channel } from "./Keyboard";
export function Settings() {
  const s = useMidi();
  return (
    <article>
      {s.virtual && (
        <div className="tools">
          <HardwareLabel>
            Virtual portamento · {s.glide ? s.glide + " ms/oct" : "Off"}{" "}
            <input
              aria-label="Portamento"
              type="range"
              min={0}
              max={2000}
              step={10}
              value={s.glide}
              onChange={(e) => {
                const glide = +e.target.value;
                midi({ glide });
                virtual.portamento(glide / 1000);
              }}
            />
          </HardwareLabel>
          <HardwareLabel>
            Virtual A4 · {s.reference.toFixed(1)} Hz
            <input
              aria-label="Virtual A4"
              type="range"
              min={420}
              max={460}
              step={0.1}
              value={s.reference}
              onChange={(e) => {
                const reference = +e.target.value;
                midi({ reference });
                virtual.tune(reference);
              }}
            />
          </HardwareLabel>
          <HardwareButton
            onClick={() => {
              midi({ reference: 440 });
              virtual.tune(440);
            }}
          >
            Reset A4
          </HardwareButton>
          {host
            ? "MIDI and audio routing are managed by the host."
            : "For MIDI input, press Virtual to enable browser audio."}
        </div>
      )}
      {!s.virtual && (
        <>
          <AudioInput />
          <MotionMode />
        </>
      )}
      {host ? (
        <>
          <h2>CZ Editor · Native instrument</h2>
          <p>
            Play MIDI on any channel or use A W S E D F T G Y H U J K. Use the
            host’s automation lanes to record parameter changes.
          </p>
          <p>
            The patch, pattern, settings and user library are saved with this
            instance. Export a library to use it in another project. Hardware
            SysEx and input monitoring are available in the web editor.
          </p>
        </>
      ) : (
        <>
          <h2>MIDI / SysEx</h2>
          <p>
            Hardware only · VIB PENDING · Vibrato sends wait for gesture end,
            sequencer stop and 500 ms after note or pedal release. Connect MIDI
            IN to detect keys played on the CZ. Send manually to override.
          </p>
          <div className="tools">
            {s.midiConnected ? (
              <HardwareButton onClick={disconnectMidi}>
                Disconnect MIDI
              </HardwareButton>
            ) : (
              <HardwareButton onClick={enable}>Connect MIDI</HardwareButton>
            )}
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
                  platform.persistence.setInterval(+e.target.value);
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
              disabled={!s.virtual && !s.output}
              onClick={() => {
                const n = s.oct + 12;
                const target = engine();
                target.on(n, "test");
                setTimeout(() => target.off(n, "test"), 500);
              }}
            >
              Test C
            </HardwareButton>
          </div>
          <div className="tools">
            <HardwareButton
              disabled={s.virtual || !s.input || !s.output || s.channel !== 0}
              onClick={s.reading ? cancelRead : readCurrent}
            >
              {s.reading ? "Cancel read" : "Read current patch"}
            </HardwareButton>
            <HardwareButton
              aria-pressed={s.autoRead}
              onClick={() => {
                if (s.autoRead) cancelRead();
                midi({ autoRead: !s.autoRead });
              }}
            >
              Auto Read
            </HardwareButton>
            Hardware · Connect MIDI IN and OUT on CH 1. Select a patch on the CZ
            to read it automatically on Program Change. Save to keep it.
          </div>
          <p>
            For reading, set MIDI BASIC · CH 01 · PROG CHANGE ENA · SOLO OFF ·
            PROTECT OFF. Restore protection afterwards.
          </p>
          <p className="caution" role="note">
            {s.output && "MIDI OUT selected · "}Memory Protect is a physical
            switch on the back of the CZ-101. If patch changes are ignored, set
            PROTECT to OFF while editing. Return it to ON when finished. The
            editor cannot read the switch position.
          </p>
          <p>
            {s.virtual
              ? "Browser audio · Send and Read require Hardware."
              : "Audio comes from the CZ-101."}{" "}
            Play A W S E D F T G Y H U J K. A selected output does not confirm
            hardware reception.
          </p>
          <p>
            Hardware voices may ignore patch changes. Retrigger restarts
            keyboard notes after SysEx and can cause audible cuts.
          </p>
          <p>
            Analog time is relative. Cutoff maps to DCW level. Pitch uses native
            units.
          </p>
          <h2>Monitor · Temporary buffer 0x60</h2>
          <pre>{s.log.join("\n") || "No MIDI traffic"}</pre>
        </>
      )}
    </article>
  );
}
