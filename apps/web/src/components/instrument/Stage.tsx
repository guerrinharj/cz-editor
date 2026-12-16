import { useGLTF } from "@react-three/drei/core/Gltf.js";
import Stage from "@cz/ui/Stage";
import { useMidi, usePatch } from "../../store";
import { amplitude, controls } from "./gestures";
import { useKeys } from "./Instrument";
// The lazy stage is only loaded on WebGL-capable clients.
const modelURL = "/models/casio_cz101_v2.glb";
useGLTF.preload(modelURL, false, false);

export default function WebStage({ failed }: { failed: () => void }) {
  const name = usePatch((s) => s.tone.name);
  const active = useKeys();
  const bend = useMidi((s) => s.bend);
  const level = usePatch((s) => amplitude(s.tone.patch));
  return (
    <Stage
      {...{ failed, name, active, bend, level, controls }}
      modelURL={modelURL}
    />
  );
}
