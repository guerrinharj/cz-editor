import {
  Object3D,
  OrthographicCamera,
  Raycaster,
  Vector2,
  MathUtils,
} from "three";
import { keyNumbers, midiFromKey } from "./playing";

export function fitCamera(
  camera: OrthographicCamera,
  width: number,
  height: number,
) {
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.top = height / 2;
  camera.bottom = -height / 2;
  camera.zoom = Math.min(width / 0.686, height / 0.195);
  camera.position.set(0, 0.034 + 0.68, 0.74);
  camera.lookAt(0, 0.034, 0);
  camera.near = 0.01;
  camera.far = 4;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
export function getParts(scene: Object3D) {
  const keys = new Map<number, Object3D>();
  const targets: Object3D[] = [];
  scene.traverse((o) => {
    const n = midiFromKey(o.name);
    if (n !== undefined) keys.set(n, o);
    if (
      n !== undefined ||
      /^(pitch_bend|volume_fader|button_09|button_1[0-6]|preset_label_[1-8])$/.test(
        o.name,
      )
    )
      targets.push(o);
  });
  if (keyNumbers.some((n) => !keys.has(n)))
    throw Error("Incomplete CZ-101 keyboard");
  const ray = new Raycaster();
  function hit(camera: OrthographicCamera, x: number, y: number) {
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return;
    ray.setFromCamera(new Vector2(x, y), camera);
    return ray.intersectObjects(targets, false)[0]?.object;
  }
  return { keys, hit };
}
export const depression = Math.PI / 60;
export function travel(angle: number, down: boolean, dt: number) {
  const target = down ? depression : 0;
  const next = MathUtils.damp(
    angle,
    target,
    down ? 95 : 43,
    Math.min(dt, 0.03),
  );
  return Math.abs(next - target) < 0.0001 ? target : next;
}
