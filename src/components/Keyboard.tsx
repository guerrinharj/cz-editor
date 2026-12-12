import { useEffect, useState } from "react";
import {
  panic,
  keyboardOn,
  keyboardOff,
  midi,
  useMidi,
  wire,
  send,
  route,
} from "../store";
import { seq, clamp } from "../lib/cz101/model";
import { Toggle, Select } from "./Controls";
import { Scope } from "./Scope";
import { Vibrato, Routing } from "./Synthesis";
const keys = "awsedftgyhujk";
function Piano() {
  const oct = useMidi((s) => s.oct),
    notes = useMidi((s) => s.notes);
  useEffect(() => {
    const pressed = new Map<string, number>();
    function down(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,select,textarea,[contenteditable]"))
      )
        return;
      const i = keys.indexOf(e.key.toLowerCase());
      if (i < 0) return;
      pressed.set(e.code, oct + i);
      keyboardOn(oct + i, e.code);
    }
    function up(e: KeyboardEvent) {
      const n = pressed.get(e.code);
      if (n !== undefined) {
        keyboardOff(n, e.code);
        pressed.delete(e.code);
      }
    }
    function blur() {
      pressed.clear();
      panic();
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [oct]);
  let white = 0;
  return (
    <div className="piano">
      {seq(37).map((i) => {
        const n = i + oct,
          black = [1, 3, 6, 8, 10].includes(i % 12);
        if (!black) white++;
        return (
          <button
            key={n}
            aria-label={"MIDI note " + n}
            className={
              (black ? "black " : "") + (notes.includes(n) ? "playing" : "")
            }
            style={black ? { left: ((white - 0.31) / 22) * 100 + "%" } : {}}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              keyboardOn(n, "p" + e.pointerId);
            }}
            onLostPointerCapture={(e) => keyboardOff(n, "p" + e.pointerId)}
            onKeyDown={(e) => {
              if (!e.repeat && e.key === " ") keyboardOn(n, "space");
            }}
            onKeyUp={(e) => {
              if (e.key === " ") keyboardOff(n, "space");
            }}
            onBlur={() => keyboardOff(n, "space")}
          >
            {i % 12 === 0 ? "C" + (n / 12 - 1) : keys[i]?.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
export function Channel() {
  const channel = useMidi((s) => s.channel);
  return (
    <Select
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
    retrigger = useMidi((s) => s.retrigger),
    live = useMidi((s) => s.live),
    output = useMidi((s) => s.output);
  const [bend, setBend] = useState(8192);
  function pitch(v: number) {
    wire.bend(v);
    setBend(v);
  }
  function shift(delta: number) {
    panic();
    midi({ oct: clamp(oct + delta, 12, 84) });
  }
  return (
    <footer>
      {retrigger && (
        <div className="caution">
          Held voices may ignore edits. Retrigger restarts notes and may cause
          audible cuts.
        </div>
      )}
      <div className="deck">
        <label className="bend">
          <input
            type="range"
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
        </label>
        <div className="play">
          <div>
            <button onClick={() => shift(-12)}>−</button> C{oct / 12 - 1}{" "}
            <button onClick={() => shift(12)}>+</button>
          </div>
          <Toggle
            label="Hold"
            on={hold}
            set={(v) => {
              wire.hold = v;
              if (!v) panic();
              midi({ hold: v });
            }}
          />
          <button
            className="panic"
            onClick={() => {
              panic();
              setBend(8192);
            }}
          >
            Panic
          </button>
        </div>
        <Vibrato />
        <Scope />
        <Routing />
        <div className="midi">
          <Channel />
          <button disabled={!output} onClick={() => send(true)}>
            Send
          </button>
          <Toggle
            label="Live Send"
            on={live}
            set={(v) => {
              midi({ live: v });
              if (!v) wire.scheduler.cancel(true);
              else send();
            }}
          />
          <div title="Restarts held notes after SysEx. May cause audible gaps.">
            <Toggle
              label="Retrigger"
              on={retrigger}
              set={(v) => {
                wire.retrigger = v;
                midi({ retrigger: v });
              }}
            />
          </div>
        </div>
      </div>
      <Piano />
    </footer>
  );
}
