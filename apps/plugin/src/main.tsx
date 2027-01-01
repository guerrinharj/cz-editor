import { createRoot } from "react-dom/client";
import { App } from "../../web/src/App";
import {
  installHost,
  midi,
  ui,
  usePatch,
  useUI,
  useMidi,
  sequencer,
} from "../../web/src/store";
import { empty, useSeq } from "../../web/src/lib/midi/sequencer";
import { Notes } from "@cz/synthesis/notes";
import {
  defaults,
  mergeLibrary,
  userBank,
  unpack,
} from "@cz/presets/patchLibrary";
import {
  protocolVersion,
  type ToNative,
  type ToUI,
  type Performance,
  type Pattern,
  type Session,
} from "@cz/platform/protocol";
import { parameters, field, value } from "@cz/platform/parameters";
import type { Patch } from "@cz/cz-core/model";
import { int, nativePatch } from "@cz/cz-core/validation";

interface Backend {
  emitEvent(id: string, message: ToNative): void;
  addEventListener(id: string, listener: (message: ToUI) => void): void;
}
const backend = (window as Window & { __JUCE__?: { backend: Backend } })
  .__JUCE__?.backend;
const root = createRoot(document.getElementById("root")!);
let receiving = false,
  ready = false;
function send(message: ToNative) {
  if (!receiving || message.type === "noteOff")
    backend?.emitEvent("cz", message);
}
const version = protocolVersion;
const performanceDefaults = { reference: 440, loFi: false, glide: 0 };
class NativeEngine extends Notes {
  private samples = new Float32Array(2048);
  settings: Performance = performanceDefaults;
  initialize() {
    return Promise.resolve();
  }
  protected start(note: number, velocity: number) {
    send({
      version,
      type: "noteOn",
      payload: { source: "editor", note, velocity },
    });
    return true;
  }
  protected end(note: number) {
    send({ version, type: "noteOff", payload: { source: "editor", note } });
  }
  restartHeld() {
    for (const note of this.notes.keys()) this.start(note, 100);
  }
  loadPatch(p: Patch) {
    this.trim(p.mode >= 2 ? 4 : 8);
  }
  bend(payload: number) {
    send({ version, type: "pitchBend", payload });
  }
  sustain(down: boolean) {
    this.hold = down;
  }
  panic() {
    this.trim(0);
    send({ version, type: "panic", payload: null });
  }
  dispose() {
    this.trim(0);
  }
  private update(change: Partial<Performance>) {
    this.settings = { ...this.settings, ...change };
    send({ version, type: "setPerformance", payload: this.settings });
  }
  setLoFi(loFi: boolean) {
    this.update({ loFi });
  }
  tune(reference: number) {
    this.update({ reference });
  }
  portamento(seconds: number) {
    this.update({ glide: Math.round(seconds * 1000) });
  }
  meter(wave: number[]) {
    if (wave.length !== 512) return;
    wave.forEach((n, i) => this.samples.fill(n / 32768, i * 4, i * 4 + 4));
  }
  waveform(buffer: Float32Array) {
    buffer.set(this.samples);
    return true;
  }
}
const engine = new NativeEngine((local) => midi({ local }));
engine.voiceLimit = () => (usePatch.getState().tone.patch.mode >= 2 ? 4 : 8);
installHost({
  engine,
  gesture(begin) {
    send({
      version,
      type: begin ? "beginGesture" : "endGesture",
      payload: null,
    });
  },
  save(name, data) {
    send({
      version,
      type: "saveFile",
      payload: { name, data: typeof data === "string" ? data : [...data] },
    });
  },
  async library(tones) {
    if (!tones) return useUI.getState().tones;
    const payload = JSON.stringify(userBank(tones));
    if (payload.length > 4000000) throw Error("Plugin library is too large");
    send({ version, type: "setLibrary", payload });
    return tones;
  },
});
sequencer.nativePlayback = true;
useSeq.subscribe(({ steps, length, bpm, division, enabled }, old) => {
  if (
    steps !== old.steps ||
    length !== old.length ||
    bpm !== old.bpm ||
    division !== old.division ||
    enabled !== old.enabled
  )
    send({
      version,
      type: "setPattern",
      payload: { steps, length, bpm, division, enabled },
    });
});
usePatch.subscribe(({ tone: t }, { tone: old }) => {
  if (receiving || t === old) return;
  if (
    t.id !== old.id ||
    t.name !== old.name ||
    t.category !== old.category ||
    t.favorite !== old.favorite ||
    t.base !== old.base
  ) {
    send({
      version,
      type: "loadPatch",
      payload: { ...t, base: t.base && [...t.base] },
    });
    return;
  }
  const changes = parameters
    .filter(({ id }) => value(t.patch, id) !== value(old.patch, id))
    .map(({ id }) => ({ id, value: value(t.patch, id) }));
  if (changes.length)
    send({ version, type: "setParameters", payload: changes });
});
function validPattern(p: Pattern) {
  return (
    int(p.bpm, 240, 30) &&
    int(p.length, 32, 1) &&
    [1, 2, 3, 4, 6, 8].includes(p.division) &&
    typeof p.enabled === "boolean" &&
    Array.isArray(p.steps) &&
    p.steps.length === 32 &&
    p.steps.every(
      (s) =>
        typeof s.tie === "boolean" &&
        int(s.velocity, 127, 1) &&
        int(s.gate, 100, 5) &&
        Array.isArray(s.notes) &&
        s.notes.length <= 128 &&
        s.notes.every((n) => int(n, 127)),
    )
  );
}
function restore(s: Session) {
  if (
    s.schemaVersion !== 1 ||
    s.mode !== "software" ||
    s.modulation.length ||
    !nativePatch(s.tone.patch)
  )
    throw Error("Invalid plugin state");
  const pattern = s.pattern ?? {
    steps: Array.from({ length: 32 }, empty),
    bpm: 110,
    division: 4,
    enabled: false,
    length: 16,
  };
  const perf = s.performance ?? performanceDefaults;
  if (
    !validPattern(pattern) ||
    !int(perf.glide, 2000) ||
    typeof perf.loFi !== "boolean" ||
    typeof perf.reference !== "number" ||
    !(perf.reference >= 420 && perf.reference <= 460)
  )
    throw Error("Invalid performance settings");
  const [current] = unpack([s.tone]);
  const tones = s.library
    ? mergeLibrary(defaults, JSON.parse(s.library))
    : defaults;
  const saved = tones.find((t) => t.id === current.id);
  const tone =
    saved && JSON.stringify(saved) === JSON.stringify(current)
      ? saved
      : current;
  engine.dispose();
  sequencer.resetKeys();
  engine.settings = perf;
  engine.hold = false;
  midi({
    reference: perf.reference,
    glide: perf.glide,
    loFi: perf.loFi,
    hold: false,
    bend: 8192,
    resetCount: useMidi.getState().resetCount + 1,
  });
  useSeq.setState({
    steps: pattern.steps,
    bpm: pattern.bpm,
    length: pattern.length,
    division: pattern.division,
    enabled: pattern.enabled,
    head: -1,
    record: false,
    cursor: 0,
  });
  usePatch.setState({ tone, past: [], future: [] });
  ui({ tones, ready: true });
  if (!ready) root.render(<App />);
  ready = true;
}
function receive(msg: ToUI) {
  if (msg.version !== version) return;
  receiving = true;
  try {
    switch (msg.type) {
      case "stateRestored":
        restore(msg.payload);
        break;
      case "parametersChanged": {
        const { tone } = usePatch.getState();
        const patch = structuredClone(tone.patch);
        for (const { id, value: n } of msg.payload) {
          const spec = parameters.find((x) => x.id === id);
          if (!spec || !int(n, spec.max, spec.min))
            throw Error("Invalid host automation");
          const { parent, key } = field(patch, spec.id);
          parent[key] = n;
        }
        if (!nativePatch(patch)) throw Error("Invalid patch");
        usePatch.setState({ tone: { ...tone, patch } });
        break;
      }
      case "activity": {
        const { notes, head, bpm, host, wave } = msg.payload;
        const prev = useMidi.getState();
        if (
          notes.every((n) => int(n, 127)) &&
          (prev.hostClock !== host ||
            prev.hostBpm !== bpm ||
            String(prev.external) !== String(notes))
        )
          midi({ external: notes, hostClock: host, hostBpm: bpm });
        if (int(head, 31, -1) && useSeq.getState().head !== head)
          useSeq.setState({ head });
        engine.meter(wave);
        break;
      }
      case "error":
        ui({ notice: msg.payload.message });
        break;
    }
  } catch (error) {
    if (ready) ui({ notice: String(error) });
    else root.render(<p>{String(error)}</p>);
  } finally {
    receiving = false;
  }
}
backend?.addEventListener("cz", receive);
function request() {
  if (ready) return;
  send({ version, type: "requestState", payload: null });
  setTimeout(request, 500);
}
if (backend) request();
else root.render(<p>Open CZ Editor in the plugin host.</p>);
