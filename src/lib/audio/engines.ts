import moduleURL from "./processor.ts?worker&url";
import type { Patch, Vibrato } from "../cz101/model";
import { encode, frame } from "../cz101/codec";
import { Transport } from "../midi/transport";
import { Notes } from "./notes";

export type Command =
  | { type: "patch"; patch: Patch }
  | { type: "vibrato"; params: Vibrato }
  | {
      type: "on" | "off" | "bend" | "sustain" | "glide" | "tuning" | "panic";
      value: number;
    };
export interface SynthEngine {
  on(n: number, id: string, velocity?: number): void;
  off(n: number, id: string): void;
  loadPatch(
    p: Patch,
    base?: Uint8Array,
    force?: boolean,
    vibrato?: boolean,
  ): void;
  bend(x: number): void;
  sustain(down: boolean): void;
  panic(): void;
  dispose(): void;
}
export class HardwareCZEngine extends Transport implements SynthEngine {
  loadPatch(p: Patch, base?: Uint8Array, force = false, vibrato = false) {
    if (this.output)
      this.scheduler.queue(
        frame(encode(p, base), this.channel),
        force,
        vibrato,
      );
  }
  dispose() {
    this.route(undefined, this.channel);
  }
}
export class VirtualCZEngine extends Notes implements SynthEngine {
  private context?: AudioContext;
  private node?: AudioWorkletNode;
  private meter?: AnalyserNode;
  waveform(buffer: Float32Array<ArrayBuffer>) {
    if (!this.meter) return false;
    this.meter.getFloatTimeDomainData(buffer);
    return true;
  }
  private loading?: Promise<void>;
  private glide = 0;
  private reference = 440;
  private wheel = 8192;
  private pedal = false;
  constructor(
    private patch: Patch,
    activity: (notes: number[]) => void,
    private error: (s: string) => void,
  ) {
    super(activity);
    this.voiceLimit = () => (this.patch.mode >= 2 ? 4 : 8);
  }
  private post(message: Command) {
    this.node?.port.postMessage(message);
  }
  initialize() {
    try {
      const ctx = (this.context ??= new AudioContext({
        latencyHint: "interactive",
      }));
      if (ctx.state !== "running")
        void ctx.resume().catch((e) => {
          if (this.context === ctx) this.error(String(e));
        });
      if (!this.loading) {
        const url = import.meta.env.DEV
          ? "/src/lib/audio/processor.ts"
          : moduleURL;
        this.loading = ctx.audioWorklet
          .addModule(url)
          .then(() => {
            if (this.context !== ctx) return;
            const node = (this.node = new AudioWorkletNode(ctx, "cz-pd", {
              numberOfInputs: 0,
              outputChannelCount: [1],
            }));
            node.onprocessorerror = () => {
              if (this.context === ctx) {
                this.dispose();
                this.error("CZ audio processor stopped");
              }
            };
            node.connect(ctx.destination);
            // Parallel tap. The display never drives or delays the audio path.
            if (ctx.createAnalyser) {
              this.meter = ctx.createAnalyser();
              this.meter.fftSize = 2048;
              node.connect(this.meter);
            }
            this.post({ type: "patch", patch: this.patch });
            this.tune(this.reference);
            this.portamento(this.glide);
            this.bend(this.wheel);
            this.sustain(this.pedal);
            // Reconcile current keys, never replay stale notes after async startup.
            for (const n of this.notes.keys())
              this.post({ type: "on", value: n });
          })
          .catch((e) => {
            if (this.context === ctx) {
              this.loading = undefined;
              this.error(String(e));
            }
          });
      }
      return this.loading;
    } catch (e) {
      this.error(String(e));
      return Promise.resolve();
    }
  }
  protected retriggerKey(n: number) {
    this.start(n);
  }
  protected start(n: number) {
    void this.initialize();
    this.post({ type: "on", value: n });
    return true;
  }
  protected end(n: number) {
    this.post({ type: "off", value: n });
  }
  restartHeld() {
    for (const n of this.notes.keys()) this.post({ type: "on", value: n });
  }
  loadPatch(patch: Patch) {
    const old = this.patch;
    this.patch = patch;
    // Zustand retains line objects for global edits. Keep all six envelopes
    // out of the worklet message stream during a vibrato drag.
    if (
      patch.lines.every((l, i) => l === old.lines[i]) &&
      patch.mode === old.mode &&
      patch.mod === old.mod &&
      patch.oct === old.oct &&
      patch.sign === old.sign &&
      patch.detOct === old.detOct &&
      patch.detNote === old.detNote &&
      patch.fine === old.fine
    ) {
      const { vwave, depth, delay, rate } = patch;
      this.post({ type: "vibrato", params: { vwave, depth, delay, rate } });
      return;
    }
    this.trim(this.voiceLimit());
    this.post({ type: "patch", patch });
  }
  bend(value: number) {
    this.wheel = value;
    this.post({ type: "bend", value });
  }
  sustain(down: boolean) {
    this.pedal = down;
    this.post({ type: "sustain", value: Number(down) });
  }
  tune(hz: number) {
    this.reference = hz;
    this.post({ type: "tuning", value: 12 * Math.log2(hz / 440) });
  }
  portamento(value: number) {
    this.glide = value;
    this.post({ type: "glide", value });
  }
  panic() {
    this.trim(0);
    this.pedal = false;
    this.wheel = 8192;
    this.post({ type: "panic", value: 0 });
  }
  dispose() {
    this.panic();
    this.node?.disconnect();
    this.node?.port.close();
    void this.context?.close();
    this.meter = undefined;
    this.node = undefined;
    this.context = undefined;
    this.loading = undefined;
  }
}
