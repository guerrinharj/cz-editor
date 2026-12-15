import Stage from "@cz/ui/Stage";
import { useMidi, usePatch } from "../../store";
import { amplitude, controls } from "./gestures";
import { useKeys } from "./Instrument";
export default function WebStage({ failed }: { failed: () => void }) {
  const name = usePatch((s) => s.tone.name);
  const active = useKeys();
  const bend = useMidi((s) => s.bend);
  const level = usePatch((s) => amplitude(s.tone.patch));
  return (
    <Stage
      {...{ failed, name, active, bend, level, controls }}
      modelURL="/models/casio_cz101.glb"
    />
  );
}
