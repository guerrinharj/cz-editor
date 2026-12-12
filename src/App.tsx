import { SequencerPanel } from "./components/Sequencer";
import "./panel.css";
import { useEffect } from "react";
import { useUI, ui } from "./store";
import { Top, Library } from "./components/Library";
import { LinePanel, Structure, Modulation } from "./components/Synthesis";
import { EnvelopePanel } from "./components/Envelope";
import { Settings } from "./components/Settings";
import { Instrument } from "./components/instrument/Instrument";
import { Keyboard } from "./components/Keyboard";
import styles from "./instrument.module.css";
export function App() {
  const { tab, native, notice } = useUI(),
    large = tab === "Envelopes";
  useEffect(() => {
    if (notice === "Library saved") {
      const id = setTimeout(() => ui({ notice: "" }), 1800);
      return () => clearTimeout(id);
    }
  }, [notice]);
  return (
    <div className={styles.instrument}>
      <Top />
      <Instrument />
      <nav>
        {[
          "Synthesis",
          "Envelopes",
          "Modulation",
          "Sequencer",
          "Patch Library",
          "Settings",
        ].map((x) => (
          <button
            key={x}
            aria-pressed={tab === x}
            onClick={() => ui({ tab: x })}
          >
            {x}
          </button>
        ))}
        <div>
          {["Analog", "Native"].map((x, i) => (
            <button
              key={x}
              aria-pressed={native === !!i}
              onClick={() => ui({ native: !!i })}
            >
              {x}
            </button>
          ))}
        </div>
      </nav>
      {notice && (
        <button
          className="toast"
          role="status"
          onClick={() => ui({ notice: "" })}
        >
          {notice} ×
        </button>
      )}
      <main key={tab}>
        {tab === "Synthesis" || large ? (
          <div className="workspace">
            {!large && (
              <div className="upper">
                <LinePanel i={0} />
                <Structure />
                <LinePanel i={1} />
              </div>
            )}
            <div className="graphs">
              <EnvelopePanel i={0} large={large} />
              <EnvelopePanel i={1} large={large} />
            </div>
          </div>
        ) : tab === "Sequencer" ? (
          <SequencerPanel />
        ) : tab === "Settings" ? (
          <Settings />
        ) : tab === "Modulation" ? (
          <Modulation />
        ) : (
          <Library />
        )}
      </main>
      <Keyboard />
    </div>
  );
}
