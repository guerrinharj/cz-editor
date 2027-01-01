import type { Patch, Line, Kind } from "@cz/cz-core/model";
import type { Tone } from "@cz/presets/patchLibrary";
import type { Transport } from "@cz/tempo-sync/clock";
import type { Capabilities } from "./services";

export const protocolVersion = 1;
type Mode = Capabilities["modes"][number];
type Index = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type ParameterId =
  | Exclude<keyof Patch, "lines">
  | `lines.${0 | 1}.${Exclude<keyof Line, Kind>}`
  | `lines.${0 | 1}.${Kind}.${"s" | "e" | `${"r" | "l"}.${Index}`}`;
type Parameter = { id: ParameterId; value: number };
type Note = { note: number; source: string };
export type EditorTone = Omit<Tone, "base"> & { base?: number[] };
type Modulation = {
  id: string;
  target: ParameterId;
  amount: number;
  enabled: boolean;
};
export interface Pattern {
  steps: { notes: number[]; gate: number; tie: boolean; velocity: number }[];
  length: number;
  division: number;
  bpm: number;
  enabled: boolean;
}
export interface Performance {
  loFi: boolean;
  glide: number;
  reference: number;
}
export interface Session {
  performance?: Performance;
  pattern?: Pattern;
  library?: string;
  schemaVersion: 1;
  tone: EditorTone;
  mode: Mode;
  modulation: Modulation[];
}
type Messages<Map> = {
  [K in keyof Map]: {
    version: typeof protocolVersion;
    requestId?: string;
    type: K;
    payload: Map[K];
  };
}[keyof Map];
export type ToNative = Messages<{
  setParameter: Parameter;
  setParameters: Parameter[];
  beginGesture: null;
  endGesture: null;
  pitchBend: number;
  setPerformance: Performance;
  setPattern: Pattern;
  setLibrary: string;
  saveFile: { name: string; data: string | number[] };
  loadPatch: EditorTone;
  sendSysEx: { operation: "sendCurrent" | "requestCurrent" };
  noteOn: Note & { velocity: number };
  noteOff: Note;
  panic: null;
  setMode: Mode;
  setModulation: Modulation;
  requestState: null;
}>;
export type ToUI = Messages<{
  parameterChanged: Parameter;
  activity: {
    notes: number[];
    head: number;
    bpm: number;
    host: boolean;
    wave: number[];
  };
  parametersChanged: Parameter[];
  patchReceived: EditorTone;
  transportChanged: Transport;
  tempoChanged: { bpm: number };
  midiDeviceChanged: {
    input?: string;
    output?: string;
    capabilities: Capabilities;
  };
  stateRestored: Session;
  error: { code: string; message: string };
}>;
