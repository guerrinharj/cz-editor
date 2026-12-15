import { createContext, useContext } from "react";
import type { Patch } from "@cz/cz-core/model";
type Selector<S> = <T>(select: (state: S) => T) => T;
export interface EditorBindings {
  usePatch: Selector<{ tone: { patch: Patch }; moving?: Patch }>;
  useUI: Selector<{ native: boolean }>;
  useMidi: Selector<{
    virtual: boolean;
    output: string;
    reading: boolean;
    live: boolean;
    vibPending: boolean;
  }>;
  edit(apply: (patch: Patch) => void): void;
  turn(
    id: string,
    value: number,
    apply: (patch: Patch, value: number) => void,
  ): void;
  begin(): void;
  finish(): void;
  send(force: boolean): void;
}
export const Editor = createContext<EditorBindings | null>(null);
export function useEditor() {
  const editor = useContext(Editor);
  if (!editor) throw Error("Provide Editor bindings to edit a patch");
  return editor;
}
