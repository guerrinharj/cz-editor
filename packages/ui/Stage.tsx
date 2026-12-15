import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei/core/Gltf.js";
import {
  CanvasTexture,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  SRGBColorSpace,
  NoToneMapping,
} from "three";
import { matrixPath } from "./Matrix";
import { fitCamera, getParts, travel, depression } from "./geometry";

interface ModelProps {
  name: string;
  active: ReadonlySet<number>;
  bend: number;
  level: number;
  controls: (
    canvas: HTMLCanvasElement,
    camera: OrthographicCamera,
    parts: ReturnType<typeof getParts>,
  ) => () => void;
  modelURL: string;
}
function LCD({
  anchor,
  name,
}: {
  name: string;
  anchor: [number, number, number];
}) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 112;
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const ctx = (texture.image as HTMLCanvasElement).getContext("2d")!;
    ctx.fillStyle = "#819171";
    ctx.fillRect(0, 0, 512, 112);
    ctx.fillStyle = "#202921";
    ctx.save();
    ctx.translate(14, 12);
    ctx.scale(4, 5);
    ctx.fill(new Path2D(matrixPath("CZ-101  /  EDIT")));
    ctx.translate(0, 10);
    ctx.fill(new Path2D(matrixPath(name.slice(0, 20))));
    ctx.restore();
    texture.needsUpdate = true;
    invalidate();
  }, [texture, name, invalidate]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={anchor} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.0755, 0.0176]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

function Model({ name, active, bend, level, controls, modelURL }: ModelProps) {
  const { scene } = useGLTF(modelURL, false, false);
  const parts = useMemo(() => getParts(scene), [scene]);
  const anchor = useMemo(() => {
    const pos = scene.getObjectByName("lcd_glass")!.position.clone();
    pos.y += 0.000225;
    return pos.toArray();
  }, [scene]);
  const { camera, gl, size, invalidate } = useThree();

  const pressed = useMemo(
    () => new MeshStandardMaterial({ color: 0x61b2cd, emissive: 0x16415b }),
    [],
  );
  useEffect(() => () => pressed.dispose(), [pressed]);
  useLayoutEffect(() => {
    const held: Array<() => void> = [];
    for (const n of active) {
      const key = parts.keys.get(n);
      if (key instanceof Mesh) {
        const original = key.material;
        key.material = pressed;
        held.push(() => {
          key.material = original;
        });
      }
    }
    return () => held.forEach((restore) => restore());
  }, [parts, active, pressed]);
  useLayoutEffect(() => {
    fitCamera(camera as OrthographicCamera, size.width, size.height);
    invalidate();
  }, [camera, size, invalidate]);
  useLayoutEffect(() => {
    scene.getObjectByName("pitch_bend")!.rotation.x = (8192 - bend) / 13000;
    scene.getObjectByName("volume_fader")!.position.z = 0.081 - level * 0.00048;
    scene.updateMatrixWorld(true);
    invalidate();
  }, [scene, bend, level, active, invalidate]);
  useEffect(
    () => controls(gl.domElement, camera as OrthographicCamera, parts),
    [camera, gl, parts, controls],
  );
  useFrame((_, dt) => {
    let moving = false;
    for (const [n, key] of parts.keys) {
      const down = active.has(n);
      key.rotation.x = travel(key.rotation.x, down, dt);
      if (key.rotation.x !== (down ? depression : 0)) moving = true;
    }
    if (moving) invalidate();
  });
  return (
    <>
      <primitive object={scene} dispose={null} />
      <LCD name={name} anchor={anchor} />
    </>
  );
}
export default function Stage({
  failed,
  ...model
}: ModelProps & { failed: () => void }) {
  const [camera] = useState(() =>
    Object.assign(new OrthographicCamera(), { manual: true }),
  );
  return (
    <Canvas
      camera={camera}
      orthographic
      frameloop="demand"
      flat
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true, toneMapping: NoToneMapping }}
      onCreated={({ gl }) => {
        gl.setClearColor(0, 0);
        gl.domElement.addEventListener("webglcontextlost", failed, {
          once: true,
        });
      }}
    >
      <hemisphereLight intensity={1.65} groundColor="#858797" />
      <directionalLight position={[-2, 5, 3]} intensity={1.65} />
      <Suspense fallback={null}>
        <Model {...model} />
      </Suspense>
    </Canvas>
  );
}
