import type { Tone } from "@cz/presets/patchLibrary";
import type { ClockSource, Transport } from "@cz/tempo-sync/clock";
import type { Patch } from "@cz/cz-core/model";
export interface Port {
  readonly id: string;
  readonly name?: string | null;
  readonly state: string;
}
export interface MidiOutput extends Port {
  // Raw channel and SysEx bytes share the same monotonic millisecond timeline.
  send(bytes: number[], timestamp: number): void;
}
export interface MidiAccess<I extends Port> {
  inputs: { values(): Iterable<I> };
  outputs: { values(): Iterable<MidiOutput> };
}
export interface MidiAdapter<I extends Port, A extends MidiAccess<I>> {
  connect(refresh: (access: A) => void): Promise<A>;
  listen(input: I, receive: ((bytes: Uint8Array) => void) | null): void;
  disconnect(access: A): void;
}
export interface Files<F> {
  read(file: F): Promise<string | ArrayBuffer>;
  save(name: string, data: string | Uint8Array<ArrayBuffer>): void;
}
export interface Persistence {
  library(save?: Tone[]): Promise<Tone[]>;
  interval(): number;
  setInterval(value: number): void;
}
export interface HostTransport {
  snapshot(): Transport;
  subscribe(listener: (state: Transport) => void): () => void;
}
export interface TempoSync {
  source: ClockSource;
  bpm(): number;
}
export interface Capabilities {
  modes: readonly ("hardware" | "software")[];
  midi: boolean;
  sysex: boolean;
  clocks: readonly ClockSource[];
}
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
export interface Platform<I extends Port, A extends MidiAccess<I>, F> {
  capabilities: Capabilities;
  sysex: CzSysEx;
  midi: MidiAdapter<I, A>;
  files: Files<F>;
  persistence: Persistence;
  tempo: TempoSync;
  host?: HostTransport;
  software?: (
    patch: Patch,
    activity: (notes: number[]) => void,
    error: (message: string) => void,
  ) => SynthEngine;
}
// Packet construction and parsing only. The transport retains sole ownership of the wire.
export interface CzSysEx {
  temporary(patch: Patch, base?: Uint8Array, channel?: number): Uint8Array;
  request(): number[];
  reply(data: Uint8Array): Uint8Array | undefined;
}
