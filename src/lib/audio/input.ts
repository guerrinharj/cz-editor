import { granted, remember, remembered, numberSetting } from "../connections";
import monitorURL from "./monitor-processor.ts?worker&url";
import { create } from "zustand";

export const useInput = create(() => ({
  bridgeReady: false,
  buffer: 180,
  fade: 40,
  pending: false,
  awaitingGesture: false,
  analyser: null as AnalyserNode | null,
  device: remembered("device"),
  channels: 0,
  mono: numberSetting("mono", 31),
  monitoring: false,
  level: numberSetting("level", 100, 50),
  error: "",
}));
const update = useInput.setState;
let session: AudioContext | undefined;
let stream: MediaStream | undefined;
let gain: GainNode | undefined;

let splitter: ChannelSplitterNode | undefined;
let monoBus: GainNode | undefined;
let generation = 0;
let connectedHere = false;
export function selectMono(mono: number) {
  const { channels } = useInput.getState();
  if (!splitter || !monoBus || mono < 0 || mono >= channels) return;
  splitter.disconnect();
  resetBridge();
  splitter.connect(monoBus, mono);
  update({ mono });
  remember("mono", mono);
}
export function disconnectInput() {
  remember("audio", 0);
  remember("monitor", 0);
  connectedHere = false;
  stopInput();
}
export async function restoreInput() {
  if (remembered("audio") !== "1" || session) return;
  const request = generation;
  if (!connectedHere && !(await granted("microphone"))) {
    if (request === generation)
      update({ error: "Connect audio to renew microphone access." });
    return;
  }
  if (request === generation) await startInput(remembered("device"), true);
}
export function resumeInput() {
  if (session && session.state !== "running")
    void session.resume().catch(() => {});
}
let processor: AudioWorkletNode | undefined;
export function coverGap(ms: number) {
  const { monitoring, buffer, fade } = useInput.getState();
  if (!monitoring || !processor || session?.state !== "running") return false;
  processor.port.postMessage({ ms: ms + 20, buffer, fade });
  return true;
}
export function resetBridge() {
  processor?.port.postMessage(null);
}
export function stopInput(error = "") {
  generation++;
  splitter = undefined;
  monoBus = undefined;
  const current = session;
  session = undefined;
  processor?.disconnect();
  processor = undefined;
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
  gain = undefined;
  if (current) void current.close().catch(() => {});
  update({
    bridgeReady: false,
    pending: false,
    awaitingGesture: false,
    analyser: null,
    channels: 0,
    monitoring: false,
    error,
  });
}

export function monitor(
  monitoring: boolean,
  level = useInput.getState().level,
) {
  if (!gain || !session) return;
  gain.gain.setTargetAtTime(
    monitoring ? level / 100 : 0,
    session.currentTime,
    0.01,
  );
  if (!monitoring) resetBridge();
  update({ monitoring, level });
  remember("monitor", Number(monitoring));
  remember("level", level);
}

export async function startInput(device: string, restoring = false) {
  if (!restoring) {
    remember("audio", 0);
    remember("monitor", 0);
  }
  stopInput();
  if (!navigator.mediaDevices?.getUserMedia) {
    stopInput("Audio capture unavailable. Use HTTPS or localhost.");
    return;
  }
  let context: AudioContext | undefined;
  try {
    context = new AudioContext({ latencyHint: "interactive" });
    session = context;
    update({ pending: true, device });
    if (restoring && context.state === "suspended")
      update({ awaitingGesture: true });
    await context.resume();
    if (session !== context) return;
    update({ awaitingGesture: false });
    const capture = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: { ideal: 32 },
        deviceId: device ? { exact: device } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    if (session !== context) {
      capture.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = capture;
    const track = capture.getAudioTracks()[0];
    track.onended = () => {
      if (session === context) stopInput("Audio input disconnected.");
    };
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    gain = context.createGain();
    gain.gain.value = 0;
    const source = context.createMediaStreamSource(capture);
    const settings = track.getSettings();
    const channels = Math.max(
      1,
      Math.min(32, settings.channelCount ?? source.channelCount),
    );
    const selected = useInput.getState();
    const previous = device === remembered("device");
    const mono = previous && selected.mono < channels ? selected.mono : 0;
    splitter = context.createChannelSplitter(channels);
    monoBus = context.createGain();
    source.connect(splitter);
    splitter.connect(monoBus, mono);

    try {
      await context.audioWorklet.addModule(monitorURL);
      if (session !== context) return;
      processor = new AudioWorkletNode(context, "cz-monitor", {
        outputChannelCount: [2],
      });
      processor.onprocessorerror = () => {
        if (session === context)
          stopInput("Audio processing failed. Reconnect audio.");
      };
    } catch {
      if (session !== context) return;
      // Direct monitoring remains usable without an AudioWorklet.
    }
    if (processor) monoBus.connect(processor).connect(analyser);
    else monoBus.connect(analyser);
    analyser.connect(gain).connect(context.destination);
    const id = settings.deviceId || device;
    connectedHere = true;
    remember("device", id);
    remember("audio", 1);
    remember("mono", mono);
    update({
      channels,
      mono,
      bridgeReady: !!processor,
      pending: false,
      analyser,
      device: id,
    });
    if (
      restoring &&
      id === device &&
      mono === selected.mono &&
      remembered("monitor") === "1"
    )
      monitor(true);
    else remember("monitor", 0);
  } catch (error) {
    if (session === context)
      stopInput(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access in your browser to connect the audio interface."
          : "Cannot open audio input. Check the device and try again.",
      );
  }
}
