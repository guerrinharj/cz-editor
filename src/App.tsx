import { HardwareButton } from "./components/Hardware";
import { SequencerPanel } from "./components/Sequencer";
import "./panel.css";
import { useEffect, useState } from "react";
import { useUI, ui } from "./store";
import { Top, Library } from "./components/Library";
import { LinePanel, Structure, Modulation } from "./components/Synthesis";
import { EnvelopePanel } from "./components/Envelope";
import { Settings } from "./components/Settings";
import { Instrument } from "./components/instrument/Instrument";
import { Keyboard } from "./components/Keyboard";
import styles from "./instrument.module.css";
export function App() {
  const [line, setLine] = useState(0);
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
      <nav aria-label="Editor">
        <small className="groupName">Programmer</small>
        {[
          "Synthesis",
          "Envelopes",
          "Modulation",
          "Sequencer",
          "Patch Library",
          "Settings",
        ].map((x) => (
          <HardwareButton
            key={x}
            aria-pressed={tab === x}
            onClick={() => ui({ tab: x })}
          >
            {x}
          </HardwareButton>
        ))}
        <div>
          <small className="groupName">Data entry</small>
          {["Analog", "Native"].map((x, i) => (
            <HardwareButton
              key={x}
              aria-pressed={native === !!i}
              onClick={() => ui({ native: !!i })}
            >
              {x}
            </HardwareButton>
          ))}
        </div>
      </nav>
      {notice && (
        <HardwareButton
          className="toast"
          role="status"
          onClick={() => ui({ notice: "" })}
        >
          {notice} ×
        </HardwareButton>
      )}
      <main key={tab}>
        {tab === "Synthesis" || large ? (
          <div className="workspace" data-line={line}>
            <div className="lineSwitch">
              {[0, 1].map((i) => (
                <HardwareButton
                  key={i}
                  aria-pressed={line === i}
                  onClick={() => setLine(i)}
                >
                  Edit line {i + 1}
                </HardwareButton>
              ))}
            </div>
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
