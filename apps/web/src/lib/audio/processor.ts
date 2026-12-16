import { CZ } from "@cz/synthesis/dsp";
import type { Command } from "./engines";
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  port: MessagePort;
}
declare function registerProcessor(
  name: string,
  ctor: typeof AudioWorkletProcessor,
): void;
class Processor extends AudioWorkletProcessor {
  private synth?: CZ;
  constructor() {
    super();
    this.port.onmessage = ({ data: m }: MessageEvent<Command>) => {
      const s = this.synth;
      if (m.type === "patch") {
        if (s) s.load(m.patch);
        else this.synth = new CZ(sampleRate, m.patch);
      } else if (s)
        switch (m.type) {
          case "loFi":
            s.loFi = m.enabled;
            break;
          case "vibrato":
            s.vibrato(m.params);
            break;
          case "on":
            s.on(m.value);
            break;
          case "off":
            s.off(m.value);
            break;
          case "bend":
            s.pitchBend(m.value);
            break;
          case "sustain":
            s.sustain(!!m.value);
            break;
          case "tuning":
            s.tuning = m.value;
            break;
          case "glide":
            s.glide = m.value;
            break;
          case "panic":
            s.panic();
        }
    };
  }
  process(_: Float32Array[][], outputs: Float32Array[][]) {
    this.synth?.render(outputs[0][0]);
    return true;
  }
}
registerProcessor("cz-pd", Processor);
