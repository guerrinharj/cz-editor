import { create } from "zustand";

export const useInput = create(() => ({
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

export function stopInput(error = "") {
  const current = session;
  session = undefined;
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
  gain = undefined;
  if (current) void current.close().catch(() => {});
  update({ pending: false, analyser: null, monitoring: false, error });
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
    context
      .createMediaStreamSource(capture)
      .connect(analyser)
      .connect(gain)
      .connect(context.destination);
    update({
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
