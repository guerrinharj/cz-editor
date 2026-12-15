import { sysex } from "./lib/midi/sysex";
import type { Platform } from "@cz/platform/services";
import { VirtualCZEngine } from "./lib/audio/engines";
import { connect } from "./lib/midi/connection";
import { library } from "./lib/storage";
import { useSeq } from "./lib/midi/sequencer";
export const platform = {
  get capabilities() {
    const midi =
      typeof navigator !== "undefined" && !!navigator.requestMIDIAccess;
    return {
      modes: ["hardware", "software"],
      midi,
      sysex: midi,
      clocks: ["internal"],
    } as const;
  },
  sysex,
  midi: {
    connect,
    listen(input, receive) {
      input.onmidimessage = receive
        ? (e) => {
            if (e.data) receive(e.data);
          }
        : null;
    },
    disconnect(access) {
      access.onstatechange = null;
    },
  },
  persistence: {
    library,
    interval: () => Number(localStorage.getItem("interval")),
    setInterval(value) {
      localStorage.setItem("interval", String(value));
    },
  },
  files: {
    read(file) {
      return file.name.toLowerCase().endsWith(".json")
        ? file.text()
        : file.arrayBuffer();
    },
    save(name, data) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data]));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
  },
  tempo: { source: "internal", bpm: () => useSeq.getState().bpm },
  software: (patch, activity, error) =>
    new VirtualCZEngine(patch, activity, error),
} satisfies Platform<MIDIInput, MIDIAccess, File>;
