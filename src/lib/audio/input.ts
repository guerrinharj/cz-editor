import monitorURL from "./monitor-processor.ts?worker&url";
import { create } from "zustand";

export const useInput = create(() => ({
  bridgeReady: false,
  buffer: 180,
  fade: 40,
  pending: false,
  analyser: null as AnalyserNode | null,
  device: "",
  monitoring: false,
  level: 25,
  error: "",
}));
const update = useInput.setState;
let session: AudioContext | undefined;
let stream: MediaStream | undefined;
let gain: GainNode | undefined;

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
    analyser: null,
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
}

export async function startInput(device: string) {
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
    await context.resume();
    if (session !== context) return;
    const capture = await navigator.mediaDevices.getUserMedia({
      audio: {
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
    if (processor) source.connect(processor).connect(analyser);
    else source.connect(analyser);
    analyser.connect(gain).connect(context.destination);
    update({
      bridgeReady: !!processor,
      pending: false,
      analyser,
      device: track.getSettings().deviceId || device,
    });
  } catch (error) {
    if (session === context)
      stopInput(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access in your browser to connect the audio interface."
          : "Cannot open audio input. Check the device and try again.",
      );
  }
}
