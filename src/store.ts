import { create } from "zustand";
import { defaults, library, raw, type Tone } from "./lib/storage";
import { frame } from "./lib/cz101/codec";
import { kinds, type Patch } from "./lib/cz101/model";
import { Transport, hex } from "./lib/midi/transport";
import { connect } from "./lib/midi/connection";
export const usePatch = create(() => ({
  tone: defaults[0],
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
  outputs: [] as MIDIOutput[],
  inputs: [] as MIDIInput[],
  input: "",
  output: "",
  channel: 0,
  live: true,
  retrigger: false,
  hold: false,
  interval: 250,
  oct: 48,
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
export const wire = new Transport(report, (notes) => midi({ notes }));
export function bytes() {
  return frame(raw(usePatch.getState().tone), wire.channel);
}
export function send(force = false) {
  if (wire.output && (force || useMidi.getState().live))
    wire.scheduler.queue(bytes(), force);
}
let dragging = false,
  recorded = false;
export function begin() {
  dragging = true;
  recorded = false;
}
export function finish() {
  dragging = false;
}
export function change(tone: Tone) {
  const s = usePatch.getState();
  if (s.tone === tone) return;
  usePatch.setState({
    tone,
    past: dragging && recorded ? s.past : [...s.past.slice(-99), s.tone],
    future: [],
  });
  recorded = true;
  if (s.tone.patch !== tone.patch || s.tone.base !== tone.base) send();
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
    past: redo ? [...past, tone] : past.slice(0, -1),
    future: redo ? future.slice(0, -1) : [...future, tone],
  });
  send();
}
export async function persist(tones?: Tone[]) {
  try {
    const saved = await library(tones);
    if (!tones && saved.length && usePatch.getState().tone === defaults[0])
      usePatch.setState({ tone: saved.find((t) => t.id === "0") ?? saved[0] });
    ui({ tones: saved, ready: true, notice: tones ? "Library saved" : "" });
  } catch (e) {
    ui({
      ...(tones ? { tones } : {}),
      notice: "Session only · IndexedDB · " + String(e),
      ready: true,
    });
  }
}
export function route(output: string, channel: number) {
  const device = useMidi.getState().outputs.find((p) => p.id === output);
  wire.route(device, channel);
  midi({ output: device?.id ?? "", channel });
}
let listening: MIDIInput | undefined;
export function listen(id: string) {
  if (listening) listening.onmidimessage = null;
  listening = useMidi.getState().inputs.find((p) => p.id === id);
  if (listening)
    listening.onmidimessage = (e) => {
      if (e.data) report("RX " + hex(e.data));
    };
  midi({ input: listening?.id ?? "" });
}
export async function enable() {
  try {
    await connect((a) => {
      const outputs = Array.from(a.outputs.values()).filter(
          (p) => p.state === "connected"
        ),
        inputs = Array.from(a.inputs.values()).filter(
          (p) => p.state === "connected"
        );
      const s = useMidi.getState();
      midi({ outputs, inputs });
      if (wire.output && !outputs.includes(wire.output)) {
        route("", s.channel);
        report("Error · MIDI disconnected");
      }
      if (listening && !inputs.includes(listening)) listen("");
    });
  } catch (e) {
    report("Error · " + String(e));
  }
}
