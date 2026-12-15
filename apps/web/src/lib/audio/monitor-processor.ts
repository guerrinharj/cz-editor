import { Bridge } from "@cz/synthesis/bridge";
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  port: MessagePort;
}
declare function registerProcessor(
  name: string,
  ctor: typeof AudioWorkletProcessor,
): void;
class MonitorProcessor extends AudioWorkletProcessor {
  private bridge = new Bridge(sampleRate);
  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      if (data === null) this.bridge.reset();
      else this.bridge.cover(data.ms, data.buffer, data.fade);
    };
  }
  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    this.bridge.process(inputs[0], outputs[0]);
    return true;
  }
}
registerProcessor("cz-monitor", MonitorProcessor);
