import { Editor } from "@cz/ui/Editor";

import { useMotion } from "./lib/midi/motion";
import { stopInput, restoreInput, resumeInput } from "./lib/audio/input";
import { HardwareButton } from "@cz/ui/Hardware";
import { SequencerPanel } from "./components/Sequencer";
import "@cz/design-system/panel.css";
import { useEffect, useState } from "react";
import {
  host,
  restoreMidi,
  useUI,
  ui,
  useMidi,
  virtual,
  begin,
  finish,
  usePatch,
  edit,
  turn,
  send,
} from "./store";
import { Top, Library } from "./components/Library";
import { LinePanel, Structure, Modulation } from "@cz/ui/Synthesis";
import { EnvelopePanel } from "@cz/ui/EnvelopePanel";
import { Settings } from "./components/Settings";
import { Instrument } from "./components/instrument/Instrument";
import { Keyboard } from "./components/Keyboard";
import styles from "@cz/design-system/instrument.module.css";
const bindings = { begin, finish, useUI, useMidi, usePatch, edit, turn, send };
export function App() {
  useEffect(() => {
    if (host) return;
    const close = () => stopInput();
    const reconnect = () => {
      if (!useMidi.getState().virtual) void restoreInput(true);
    };
    const show = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      void restoreMidi();
      if (!useMidi.getState().virtual) void restoreInput();
    };
    const focus = () => {
      void restoreMidi(true);
      reconnect();
    };
    const resume = () => {
      resumeInput();
      if (useMidi.getState().virtual && useMidi.getState().input)
        void virtual.initialize();
    };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    window.addEventListener("click", resume);
    window.addEventListener("pageshow", show);
    window.addEventListener("focus", focus);
    navigator.mediaDevices?.addEventListener("devicechange", reconnect);
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      window.removeEventListener("click", resume);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("focus", focus);
      navigator.mediaDevices?.removeEventListener("devicechange", reconnect);
      close();
    };
  }, []);
  const recording = useMotion((s) => s.recording);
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
    <Editor.Provider value={bindings}>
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
              aria-label={x}
              className={x === "Sequencer" && recording ? "motionRec" : ""}
              aria-pressed={tab === x}
              onClick={() => ui({ tab: x })}
            >
              {x === "Sequencer" && recording ? "● Seq Rec" : x}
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
            {!host && (
              <a
                className="cap pluginDownload"
                href="/downloads/CZ-Editor-1.0.0-macOS-arm64.zip"
                download
                aria-label="Download plugin for macOS on Apple silicon, VST3 and AU"
                title="VST3 + AU · macOS on Apple silicon · ZIP with installation instructions"
              >
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                >
                  <path d="M8 1v9m-4-4 4 4 4-4M2 10v4h12v-4" />
                </svg>
                <span>
                  <span>Download </span>plugin
                </span>
              </a>
            )}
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
    </Editor.Provider>
  );
}
