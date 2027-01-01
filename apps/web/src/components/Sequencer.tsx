import { ConfirmButton } from "./ConfirmButton";
import { HardwareSlider, HardwareButton, HardwareLabel } from "@cz/ui/Hardware";
import { useSeq, write, empty } from "../lib/midi/sequencer";
import { useMotion } from "../lib/midi/motion";
import { host, motion, sequencer, useMidi, ui } from "../store";
import { seq } from "@cz/cz-core/model";
const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
function pitch(n: number) {
  return names[n % 12] + (Math.floor(n / 12) - 1);
}
const set = useSeq.setState;
export function SequencerPanel() {
  const { recording, tracks } = useMotion();
  const s = useSeq(),
    step = s.steps[s.cursor];
  const sync = useMidi((m) => m.hostClock),
    bpm = useMidi((m) => m.hostBpm);
  const isVirtual = useMidi((m) => m.virtual);
  const output = useMidi((m) => m.virtual || m.output),
    input = useMidi((m) => m.input);
  return (
    <article className="sequencer">
      <h2>
        Step sequencer ·{" "}
        {s.head < 0
          ? s.enabled && sync
            ? "Waiting for host"
            : "Stopped"
          : "Step " + (s.head + 1)}{" "}
        / {s.length}
      </h2>
      <div className="tools">
        <HardwareButton
          aria-pressed={s.record}
          onClick={() => sequencer.record()}
        >
          ● Step Rec
        </HardwareButton>
        {!host && (
          <HardwareButton
            disabled={!output}
            aria-pressed={recording}
            onClick={() => {
              if (recording) {
                motion.arm(false);
                return;
              }
              if (s.head < 0) sequencer.play();
              motion.arm(true);
              ui({ tab: "Synthesis" });
            }}
          >
            ● Motion Rec
          </HardwareButton>
        )}
        <HardwareButton
          disabled={!output}
          aria-pressed={s.enabled || s.head >= 0}
          onClick={() => sequencer.play()}
        >
          {host && sync ? "Follow host" : "▶ Play"}
        </HardwareButton>
        <HardwareButton onClick={() => sequencer.stop()}>■ Stop</HardwareButton>
        <HardwareLabel>
          {sync ? "Host BPM" : "BPM"}
          {!sync && (
            <HardwareSlider
              min={30}
              max={240}
              value={s.bpm}
              onChange={(e) => set({ bpm: +e.target.value })}
            />
          )}
          {sync ? +bpm.toFixed(2) : s.bpm}
        </HardwareLabel>
        <HardwareLabel>
          Rate
          <select
            value={s.division}
            onChange={(e) => set({ division: +e.target.value })}
          >
            {[1, 2, 3, 4, 6, 8].map((n) => (
              <option key={n} value={n}>
                {n === 3 ? "1/8 T" : n === 6 ? "1/16 T" : "1/" + n * 4}
              </option>
            ))}
          </select>
        </HardwareLabel>
        <HardwareLabel>
          Length
          <select
            value={s.length}
            onChange={(e) => {
              sequencer.stop();
              set({ length: +e.target.value, cursor: 0 });
            }}
          >
            {seq(32).map((n) => (
              <option key={n}>{n + 1}</option>
            ))}
          </select>
        </HardwareLabel>
        {!host && (
          <>
            <HardwareButton
              aria-pressed={s.liveTranspose}
              onClick={() =>
                set({ liveTranspose: !s.liveTranspose, transpose: 0 })
              }
            >
              Key transpose · {s.transpose}
            </HardwareButton>
            <HardwareButton onClick={() => ui({ tab: "Settings" })}>
              {input ? "MIDI IN ●" : "Set MIDI I/O"}
            </HardwareButton>
          </>
        )}
      </div>
      {!host && (
        <>
          <div className="tools">
            <strong>Motion · {tracks.length}</strong>
            {tracks.map((id) => (
              <HardwareButton
                key={id}
                aria-label={"Remove motion " + id}
                onClick={() => motion.clear(id)}
              >
                {id} ×
              </HardwareButton>
            ))}
            {!!tracks.length && (
              <HardwareButton onClick={() => motion.clear()}>
                Clear motion
              </HardwareButton>
            )}
          </div>
          <p>
            Motion Rec starts the loop. Turn knobs, then return here and press
            Stop. Play repeats the movements. Recording a knob again replaces
            its track. Motion lasts until reload.
          </p>
        </>
      )}
      {!isVirtual && (
        <p>
          Hardware follows Live Send timing. Vibrato motion is Virtual only.
        </p>
      )}
      <div className="pattern">
        {s.steps.slice(0, s.length).map((x, i) => (
          <HardwareButton
            key={i}
            aria-pressed={s.cursor === i}
            className={s.head === i ? "current" : ""}
            onClick={() => {
              sequencer.resetKeys();
              set({ cursor: i });
            }}
          >
            <small>{String(i + 1).padStart(2, "0")}</small>
            <strong>
              {x.tie
                ? "Tie"
                : x.notes.length
                  ? x.notes.map(pitch).join(" ")
                  : "—"}
            </strong>
            <i
              style={{
                width: (x.notes.length ? (x.velocity / 127) * 100 : 0) + "%",
              }}
            />
          </HardwareButton>
        ))}
      </div>
      <div className="tools">
        <strong>Step {s.cursor + 1}</strong>
        <HardwareLabel>
          Note
          <select
            value={step.notes[0] ?? -1}
            onChange={(e) =>
              write({ ...step, tie: false, notes: [+e.target.value] })
            }
          >
            <option value="-1" disabled>
              —
            </option>
            {seq(128).map((n) => (
              <option key={n} value={n}>
                {pitch(n)}
              </option>
            ))}
          </select>
        </HardwareLabel>
        <HardwareButton onClick={() => write(empty(), s.record)}>
          Rest
        </HardwareButton>
        <HardwareButton
          onClick={() => write({ ...empty(), tie: true }, s.record)}
        >
          Tie
        </HardwareButton>
        <HardwareLabel>
          Velocity
          <HardwareSlider
            min={1}
            max={127}
            value={step.velocity}
            onChange={(e) => write({ ...step, velocity: +e.target.value })}
          />
          {step.velocity}
        </HardwareLabel>
        <HardwareLabel>
          Gate
          <HardwareSlider
            min={5}
            max={100}
            value={step.gate}
            onChange={(e) => write({ ...step, gate: +e.target.value })}
          />
          {step.gate}%
        </HardwareLabel>
        <ConfirmButton
          label="Clear"
          question="Clear all 32 steps?"
          accept={() => {
            sequencer.stop();
            set({ steps: Array.from({ length: 32 }, empty), cursor: 0 });
          }}
        />
      </div>
      <p>
        Select a step and edit Note, or arm Step Rec and play a note or chord on{" "}
        {host ? "the editor keyboard" : "the CZ or virtual keyboard"}. Release
        all keys to advance. Rest and Tie advance while recording.
      </p>
      {host ? (
        <p>
          Enable playback to follow the host transport. Without host timing, the
          processor uses the BPM above. The pattern is saved with the project.
        </p>
      ) : (
        <p>
          Key transpose uses C4 (60) as the center during playback. Input
          follows the selected channel with no MIDI echo. Patterns last until
          reload.
        </p>
      )}
    </article>
  );
}
