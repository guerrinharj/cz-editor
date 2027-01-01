import {
  permissionState,
  remember,
  remembered,
  numberSetting,
} from "./lib/connections";
import type { MotionMode } from "./lib/midi/transport";
import {
  coverGap,
  resetBridge,
  stopInput,
  restoreInput,
} from "./lib/audio/input";
import { create } from "zustand";
import { defaults, raw, MigrationError, type Tone } from "./lib/storage";
import { Motion } from "./lib/midi/motion";
import { Sequencer, useSeq } from "./lib/midi/sequencer";
import { decode, frame } from "@cz/sysex/codec";
import { clamp, kinds, type Patch } from "@cz/cz-core/model";
import { HardwareCZEngine, type SynthEngine } from "./lib/audio/engines";
import { hex } from "./lib/midi/transport";
import { platform } from "./platform";
export const usePatch = create(() => ({
  tone: defaults[0],
  moving: undefined as Patch | undefined,
  past: [] as Tone[],
  future: [] as Tone[],
}));
export const useUI = create(() => ({
  tab: "Synthesis",
  native: false,
  tones: defaults,
  notice: "",
  ready: false,
}));
export const ui = useUI.setState;
export const useMidi = create(() => ({
  hostClock: false,
  hostBpm: 110,
  virtual: true,
  loFi: false,
  glide: 0,
  reference: 440,
  outputs: [] as MIDIOutput[],
  inputs: [] as MIDIInput[],
  midiConnected: false,
  input: "",
  output: "",
  channel: 0,
  vibPending: false,
  reading: false,
  autoRead: true,
  live: true,
  motionMode: "Classic" as MotionMode,
  retrigger: false,
  hold: false,
  interval: 250,
  oct: 48,
  bend: 8192,
  external: [] as number[],
  local: [] as number[],
  resetCount: 0,
  notes: [] as number[],
  log: [] as string[],
  tx: 0,
}));
export const midi = useMidi.setState;
export function report(msg: string) {
  midi((s) => ({
    log: [msg, ...s.log.slice(0, 49)],
    tx: s.tx + Number(msg.startsWith("TX F0")),
  }));
  if (msg.startsWith("Error")) ui({ notice: msg });
}
export const wire = new HardwareCZEngine(report, (notes) => midi({ notes }));
wire.coverGap = coverGap;
wire.resetBridge = resetBridge;
export function setRetrigger(retrigger: boolean, motionMode = wire.mode) {
  wire.cancelTransitions();
  wire.mode = motionMode;
  wire.scheduler.minimumInterval =
    retrigger && motionMode !== "Classic" ? 250 : 0;
  wire.retrigger = retrigger;
  wire.scheduler.schedule();
  midi({ retrigger, motionMode });
}
wire.voiceLimit = () => (usePatch.getState().tone.patch.mode >= 2 ? 4 : 8);
export interface Host {
  engine: SynthEngine & {
    hold: boolean;
    initialize(): Promise<void>;
    waveform(samples: Float32Array<ArrayBuffer>): boolean;
    restartHeld(): void;
    tune(reference: number): void;
    portamento(seconds: number): void;
    setLoFi(enabled: boolean): void;
  };
  gesture(begin: boolean): void;
  save: typeof platform.files.save;
  library: typeof platform.persistence.library;
}
export let host: Host | undefined;
export function installHost(adapter: Host) {
  host = adapter;
  virtual = adapter.engine;
}
export let virtual: Host["engine"] = platform.software(
  usePatch.getState().tone.patch,
  (local) => midi({ local }),
  (msg) => report("Error · Audio · " + msg),
);
export const engine = (): SynthEngine =>
  useMidi.getState().virtual ? virtual : wire;
export function source(isVirtual: boolean) {
  if (host) return;
  const s = useMidi.getState();
  if (s.virtual !== isVirtual) {
    sequencer.stop();
    if (isVirtual) stopInput();
    if (s.virtual) virtual.dispose();
    else wire.dispose();
    midi({ virtual: isVirtual });
    remember("hardware", Number(!isVirtual));
    route(s.output, s.channel, false);
    if (!isVirtual) send();
  }
  if (isVirtual) void virtual.initialize();
  else void restoreInput();
}
usePatch.subscribe((s, prev) => {
  const patch = s.moving ?? s.tone.patch;
  if (patch !== (prev.moving ?? prev.tone.patch)) virtual.loadPatch(patch);
});
export function setLoFi(loFi: boolean) {
  virtual.setLoFi(loFi);
  midi({ loFi });
}
export function pitch(value: number) {
  if (useMidi.getState().virtual || wire.output) engine().bend(value);
  midi({ bend: value });
}
export const motion = new Motion(() => {
  const s = usePatch.getState();
  const moving = motion.patch(s.tone.patch);
  if (!moving && !s.moving) return;
  const from = s.moving ?? s.tone.patch,
    to = moving ?? s.tone.patch;
  if (JSON.stringify(from) === JSON.stringify(to) && moving) return;
  usePatch.setState({ moving });
  send();
});
export function turn(
  id: string,
  value: number,
  apply: (p: Patch, n: number) => void,
) {
  if (!motion.capture(id, value, apply)) edit((p) => apply(p, value));
}
export const sequencer = new Sequencer(
  {
    get output() {
      return useMidi.getState().virtual || wire.output;
    },
    on: (n, id, v) => engine().on(n, id, v),
    off: (n, id) => engine().off(n, id),
  },
  motion,
  platform.tempo,
);
const inputNotes = new Set<number>();
let inputPedal = false;
wire.scheduler.playing = () =>
  wire.notes.size > 0 ||
  inputNotes.size > 0 ||
  inputPedal ||
  dragging ||
  useSeq.getState().head >= 0;
wire.scheduler.onVibratoPending = (vibPending) => midi({ vibPending });
const localKeys = new Map<string, number>();
const latched = new Set<number>();
function showLocal() {
  midi({ local: [...localKeys.values(), ...latched] });
}
function resetKeys() {
  localKeys.clear();
  latched.clear();
  midi((s) => ({
    local: [],
    external: [],
    bend: 8192,
    resetCount: s.resetCount + 1,
  }));
}
export function panic() {
  resetKeys();
  inputPedal = false;
  inputNotes.clear();
  sequencer.stop();
  engine().panic();
}
export function shiftOctave(direction: -1 | 1) {
  if (host) {
    host.engine.dispose();
    resetKeys();
    host.engine.bend(8192);
  } else panic();
  midi({ oct: clamp(useMidi.getState().oct + direction * 12, 12, 84) });
}
export function keyboardOn(n: number, id: string) {
  sequencer.input(n, 100, id);
  if (useMidi.getState().virtual || wire.output) engine().on(n, id);
  else {
    if (!latched.delete(n)) localKeys.set(id, n);
    showLocal();
  }
}
export function keyboardOff(n: number, id: string) {
  sequencer.input(n, 0, id);
  engine().off(n, id);
  if (localKeys.delete(id)) {
    if (wire.hold) latched.add(n);
    showLocal();
  }
}
let timeout: ReturnType<typeof setTimeout> | undefined;
let inFlight = false;
let pendingProgram: number | undefined;
let requestedProgram: number | undefined;
export function cancelRead() {
  clearTimeout(timeout);
  inFlight = false;
  pendingProgram = requestedProgram = undefined;
  midi({ reading: false });
}
function canRead() {
  return (
    !useMidi.getState().virtual &&
    !!listening &&
    !!wire.output &&
    wire.channel === 0
  );
}
export function readCurrent() {
  if (!canRead() || useMidi.getState().reading) return;
  sequencer.stop();
  requestCurrent();
}
// Current Sound replies contain no program number. Never overlap requests.
function queueRead(program: number) {
  pendingProgram = program;
  wire.scheduler.cancel(true);
  midi({ reading: true });
  if (inFlight) return;
  clearTimeout(timeout);
  timeout = setTimeout(requestCurrent, 120);
}
function requestCurrent() {
  if (!canRead()) {
    cancelRead();
    return;
  }
  requestedProgram = pendingProgram;
  pendingProgram = undefined;
  inFlight = true;
  midi({ reading: true });
  if (!wire.requestSound()) {
    cancelRead();
    return;
  }
  timeout = setTimeout(() => {
    if (retryLatest()) return;
    cancelRead();
    report(
      "Error · No CZ reply. Check both cables, channel 1 and MIDI settings.",
    );
  }, 4000);
}
function retryLatest() {
  if (pendingProgram === undefined) return false;
  inFlight = false;
  queueRead(pendingProgram);
  return true;
}
function receive(data: Uint8Array) {
  report("RX " + hex(data));
  if (
    data.length === 2 &&
    data[0] === 0xc0 &&
    data[1] < 80 &&
    useMidi.getState().autoRead &&
    canRead()
  ) {
    queueRead(data[1]);
    return;
  }
  if (
    data.length === 3 &&
    ((data[0] & 240) === 144 || (data[0] & 240) === 128) &&
    (data[0] & 15) === wire.channel
  ) {
    if (data[0] >= 144 && data[2]) inputNotes.add(data[1]);
    else if (inputNotes.delete(data[1]) && !useMidi.getState().virtual)
      wire.scheduler.released();
    if (useMidi.getState().virtual) {
      const id = "in" + data[1];
      if (data[0] >= 144 && data[2]) virtual.on(data[1], id, data[2]);
      else virtual.off(data[1], id);
    }
    midi({ external: [...inputNotes] });
    sequencer.input(data[1], data[0] < 144 ? 0 : data[2], "in" + data[1]);
  }
  if (
    data.length === 3 &&
    data[0] === 176 + wire.channel &&
    [120, 123].includes(data[1])
  ) {
    if (inputPedal || inputNotes.size) wire.scheduler.released();
    inputPedal = false;
    inputNotes.clear();
    midi({ external: [] });
    sequencer.resetKeys();
    if (useMidi.getState().virtual) panic();
  }
  if (data.length === 3 && data[0] === 224 + wire.channel) {
    const bend = data[1] + 128 * data[2];
    midi({ bend });
    if (useMidi.getState().virtual) virtual.bend(bend);
  }
  if (data.length === 3 && data[0] === 176 + wire.channel && data[1] === 64) {
    const down = data[2] >= 64;
    if (useMidi.getState().virtual) virtual.sustain(down);
    else {
      if (inputPedal && !down) wire.scheduler.released();
      inputPedal = down;
    }
  }
  if (!inFlight) return;
  const base = platform.sysex.reply(data);
  if (!base || retryLatest()) return;
  const tone = {
    ...defaults[0],
    id: crypto.randomUUID(),
    name:
      requestedProgram === undefined
        ? "CZ Current Sound"
        : "CZ Program " + String(requestedProgram + 1).padStart(2, "0"),
    base,
    patch: decode(base),
  };
  change(tone);
  cancelRead();
  ui({ notice: "CZ sound received · Save to keep it in your library" });
}
export function bytes() {
  return frame(raw(usePatch.getState().tone), wire.channel);
}
function vibratoChanged(a: Patch, b: Patch) {
  return (
    a.rate !== b.rate ||
    a.delay !== b.delay ||
    a.depth !== b.depth ||
    a.vwave !== b.vwave
  );
}
export function send(force = false, vibrato = false) {
  if (
    !useMidi.getState().reading &&
    wire.output &&
    (force || useMidi.getState().live)
  ) {
    const {
      tone: { patch, base },
      moving,
    } = usePatch.getState();
    // The hardware scheduler defers vibrato writes while playing.
    const audible = moving
      ? { ...moving, rate: patch.rate, delay: patch.delay, depth: patch.depth }
      : patch;
    wire.loadPatch(audible, base, force, vibrato);
  }
}
let dragging = false,
  recorded = false;
export function begin() {
  host?.gesture(true);
  dragging = true;
  recorded = false;
}
export function finish() {
  host?.gesture(false);
  dragging = false;
}
// Explicit preset recall is distinct from a parameter gesture. A selected
// memory may already be active locally while the device has another sound.
export function recall(tone: Tone) {
  cancelRead();
  change(tone, true);
  if (useMidi.getState().virtual) virtual.restartHeld();
  else if (useMidi.getState().live) send(true);
}
export function change(tone: Tone, recalling = false) {
  const s = usePatch.getState();
  if (s.tone === tone) return;
  usePatch.setState({
    tone,
    moving: motion.patch(tone.patch),
    past: dragging && recorded ? s.past : [...s.past.slice(-99), s.tone],
    future: [],
  });
  recorded = true;
  if (!recalling && (s.tone.patch !== tone.patch || s.tone.base !== tone.base))
    send(false, vibratoChanged(s.tone.patch, tone.patch));
}
export function edit(fn: (patch: Patch) => void) {
  const t = usePatch.getState().tone,
    patch = structuredClone(t.patch);
  fn(patch);
  // Retain references for Zustand selectors on unaffected panels.
  patch.lines.forEach((line, i) => {
    const previous = t.patch.lines[i];
    for (const k of kinds)
      if (JSON.stringify(line[k]) === JSON.stringify(previous[k]))
        line[k] = previous[k];
    if (
      kinds.every((k) => line[k] === previous[k]) &&
      line.w1 === previous.w1 &&
      line.w2 === previous.w2 &&
      line.DCAkey === previous.DCAkey &&
      line.DCWkey === previous.DCWkey
    )
      patch.lines[i] = previous;
  });
  if (JSON.stringify(patch) !== JSON.stringify(t.patch))
    change({ ...t, patch });
}
export function historyMove(redo = false) {
  const { tone, past, future } = usePatch.getState(),
    next = (redo ? future : past).at(-1);
  if (!next) return;
  usePatch.setState({
    tone: next,
    moving: motion.patch(next.patch),
    past: redo ? [...past, tone] : past.slice(0, -1),
    future: redo ? future.slice(0, -1) : [...future, tone],
  });
  send(false, vibratoChanged(tone.patch, next.patch));
}
let migrationFailure: unknown;
export async function persist(tones?: Tone[]) {
  if (tones && migrationFailure) {
    ui({ tones, notice: "Session only · Export Library before reloading" });
    return;
  }
  try {
    const saved = await (host?.library ?? platform.persistence.library)(tones);
    migrationFailure = undefined;
    if (!tones && saved.length && usePatch.getState().tone === defaults[0])
      usePatch.setState({ tone: saved.find((t) => t.id === "0") ?? saved[0] });
    ui({ tones: saved, ready: true, notice: tones ? "Library saved" : "" });
  } catch (e) {
    if (!tones) migrationFailure = e;
    ui({
      ...(e instanceof MigrationError
        ? { tones: e.recovered }
        : tones
          ? { tones }
          : {}),
      notice: "Session only · Export Library to keep changes · " + String(e),
      ready: true,
    });
  }
}
export function route(output: string, channel: number, save = true) {
  if (save) {
    remember("channel", channel);
    if (output !== useMidi.getState().output) remember("output", output);
  }
  const device = useMidi.getState().outputs.find((p) => p.id === output);
  cancelRead();
  sequencer.stop();
  inputPedal = false;
  inputNotes.clear();
  resetKeys();
  virtual.panic();
  wire.route(useMidi.getState().virtual ? undefined : device, channel);
  midi({ output: device?.id ?? "", channel });
}
let listening: MIDIInput | undefined;
export function listen(id: string, save = true) {
  if (save) remember("input", id);
  if (useMidi.getState().virtual) {
    panic();
    if (id) void virtual.initialize();
  }
  inputPedal = false;
  inputNotes.clear();
  cancelRead();
  sequencer.stop();
  if (listening) platform.midi.listen(listening, null);
  listening = useMidi.getState().inputs.find((p) => p.id === id);
  if (listening) platform.midi.listen(listening, receive);
  midi({ input: listening?.id ?? "", external: [] });
}
let connected: MIDIAccess | undefined;
let connecting: Promise<void> | undefined;
function refreshPorts(access: MIDIAccess) {
  const outputs = Array.from(access.outputs.values()).filter(
    (p) => p.state === "connected",
  );
  const inputs = Array.from(access.inputs.values()).filter(
    (p) => p.state === "connected",
  );
  const s = useMidi.getState();
  midi({ outputs, inputs });
  const output = outputs.find(
    (p) => p.id === (s.output || remembered("output")),
  );
  if (s.output && !output) report("Error · MIDI disconnected");
  if (
    (output?.id ?? "") !== s.output ||
    (!s.virtual && wire.output !== output)
  ) {
    if (s.virtual) midi({ output: output?.id ?? "" });
    else route(output?.id ?? "", s.channel, false);
  }
  const input = inputs.find((p) => p.id === (s.input || remembered("input")));
  if (listening !== input) listen(input?.id ?? "", false);
}
export async function enable() {
  if (connected) {
    refreshPorts(connected);
    return;
  }
  if (!connecting)
    connecting = platform.midi
      .connect(refreshPorts)
      .then((access) => {
        connected = access;
        midi({ midiConnected: true });
        remember("midi", 1);
      })
      .catch((e) => report("Error · " + String(e)))
      .finally(() => {
        connecting = undefined;
      });
  await connecting;
}
export function disconnectMidi() {
  if (connected) platform.midi.disconnect(connected);
  connected = undefined;
  remember("midi", 0);
  remember("output", "");
  remember("input", "");
  const s = useMidi.getState();
  if (s.input) listen("", false);
  if (s.output) route("", s.channel, false);
  midi({ inputs: [], outputs: [], midiConnected: false });
}
export function restoreConnections() {
  const channel = numberSetting("channel", 15);
  const hardware = remembered("hardware") === "1";
  midi({ channel, virtual: !hardware });
  wire.channel = channel;
  if (hardware) void restoreInput();
  void restoreMidi();
}

export async function restoreMidi(silent = false) {
  if (connected || connecting || remembered("midi") !== "1") return;
  const state = await permissionState("midi");
  if (remembered("midi") !== "1" || state === "denied") return;
  if (!silent || state === "granted") await enable();
}
