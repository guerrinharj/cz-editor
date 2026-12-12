import { useMidi, route, listen, enable, wire, midi } from "../store";
import { Channel } from "./Keyboard";
export function Settings() {
  const s = useMidi();
  return (
    <article>
      <h2>MIDI / SysEx</h2>
      <div className="tools">
        <button onClick={enable}>Connect MIDI</button>
        <label>
          Input
          <select value={s.input} onChange={(e) => listen(e.target.value)}>
            <option value="">None</option>
            {s.inputs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.id}
              </option>
            ))}
          </select>
        </label>
        <label>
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
        </label>
        <Channel />
        <label>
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
        </label>
        <button
          disabled={!s.output}
          onClick={() => {
            const n = s.oct + 12;
            wire.on(n, "test");
            setTimeout(() => wire.off(n, "test"), 500);
          }}
        >
          Test C
        </button>
      </div>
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
