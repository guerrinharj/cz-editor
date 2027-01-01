import { HardwareSlider, HardwareButton, HardwareLabel } from "@cz/ui/Hardware";
import {
  host,
  setRetrigger,
  setLoFi,
  shiftOctave,
  panic,
  pitch,
  midi,
  useMidi,
  virtual,
  wire,
  send,
  route,
} from "../store";
import { seq } from "@cz/cz-core/model";
import { HardwareToggle, HardwareSelector } from "@cz/ui/Controls";
import { Scope } from "./Scope";
import { Vibrato, Routing } from "@cz/ui/Synthesis";
export function Channel() {
  const channel = useMidi((s) => s.channel);
  return (
    <HardwareSelector
      label="CH"
      value={channel}
      options={seq(16).map((i) => String(i + 1))}
      set={(v) => route(useMidi.getState().output, v)}
    />
  );
}
export function Keyboard() {
  const oct = useMidi((s) => s.oct),
    hold = useMidi((s) => s.hold),
    hardware = useMidi((s) => !s.virtual),
    mode = useMidi((s) => s.motionMode),
    loFi = useMidi((s) => s.loFi),
    retrigger = useMidi((s) => s.retrigger),
    live = useMidi((s) => s.live),
    output = useMidi((s) => !s.virtual && s.output);
  const bend = useMidi((s) => s.bend);
  return (
    <footer>
      {hardware && retrigger && mode === "Classic" && (
        <div className="caution">
          Held voices may ignore edits. Retrigger restarts notes and may cause
          audible cuts.
        </div>
      )}
      <div className="deck">
        <HardwareLabel className="bend">
          <HardwareSlider
            aria-label="Pitch bend"
            min={0}
            max={16383}
            value={bend}
            onChange={(e) => pitch(+e.target.value)}
            onPointerUp={() => pitch(8192)}
            onPointerCancel={() => pitch(8192)}
            onKeyUp={() => pitch(8192)}
            onBlur={() => pitch(8192)}
          />
          Bend
        </HardwareLabel>
        <div className="play">
          <div>
            <HardwareButton
              aria-keyshortcuts="Z"
              title="Octave down (Z)"
              onClick={() => shiftOctave(-1)}
            >
              −
            </HardwareButton>{" "}
            C{oct / 12 - 1}{" "}
            <HardwareButton
              aria-keyshortcuts="X"
              title="Octave up (X)"
              onClick={() => shiftOctave(1)}
            >
              +
            </HardwareButton>
          </div>
          <HardwareToggle
            label="Hold"
            on={hold}
            set={(v) => {
              virtual.hold = wire.hold = v;
              if (!v) {
                if (host) host.engine.dispose();
                else panic();
              }
              midi({ hold: v });
            }}
          />
          <HardwareButton
            className="panic"
            onClick={() => {
              panic();
            }}
          >
            Panic
          </HardwareButton>
        </div>
        <Vibrato />
        <Scope />
        <Routing />
        <div className="midi">
          {host ? (
            <small>Host MIDI · Omni</small>
          ) : (
            <>
              <Channel />
              <HardwareButton disabled={!output} onClick={() => send(true)}>
                Send
              </HardwareButton>
              <HardwareToggle
                disabled={!hardware}
                label="Live Send"
                on={live}
                set={(v) => {
                  midi({ live: v });
                  if (!v) wire.scheduler.cancel(true);
                  else send();
                }}
              />
            </>
          )}
          {hardware ? (
            <div title="Restarts held notes after SysEx. May cause audible gaps.">
              <HardwareToggle
                label="Retrigger"
                on={retrigger}
                set={(v) => setRetrigger(v)}
              />
            </div>
          ) : (
            <div title="Virtual only · Adds grain and softens high frequencies">
              <HardwareToggle label="DAC Lo-Fi" on={loFi} set={setLoFi} />
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
