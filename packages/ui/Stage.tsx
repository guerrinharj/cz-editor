import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei/core/Gltf.js";
import {
  CanvasTexture,
  Color,
  Source,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  SRGBColorSpace,
  NoToneMapping,
  PCFShadowMap,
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

  useLayoutEffect(() => {
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow =
        /^(key_midi_|button_|pitch_bend|volume_fader|power_switch|left_cheek|right_cheek)/.test(
          object.name,
        );
      object.receiveShadow = !object.name.startsWith("led_");
    });
  }, [scene]);

  useLayoutEffect(() => {
    // All three panel_print meshes share the same 2704 × 832 panel artwork.
    const panel = scene.getObjectByName("panel_print_0");
    if (
      !(panel instanceof Mesh && panel.material instanceof MeshStandardMaterial)
    )
      return;
    const material = panel.material;
    const original = material.map;
    if (!original) return;
    const image = original.image as CanvasImageSource;
    const canvas = document.createElement("canvas");
    canvas.width = 2704;
    canvas.height = 832;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    // Extend the blank strip beside the wordmark, keeping the model number.
    ctx.drawImage(image, 120, 8, 32, 64, 160, 8, 176, 64);
    const map = original.clone();
    map.source = new Source(canvas);
    map.needsUpdate = true;
    material.map = map;
    return () => {
      material.map = original;
      map.dispose();
    };
  }, [scene]);

  // Share one temporary highlight per key finish. The cached glTF materials stay untouched.
  const highlights = useMemo(
    () => new Map<MeshStandardMaterial, MeshStandardMaterial>(),
    [],
  );
  useEffect(
    () => () => {
      highlights.forEach((material) => material.dispose());
      highlights.clear();
    },
    [highlights],
  );
  useLayoutEffect(() => {
    const held: Array<() => void> = [];
    for (const n of active) {
      const key = parts.keys.get(n);
      if (
        !(key instanceof Mesh && key.material instanceof MeshStandardMaterial)
      )
        continue;
      const original = key.material;
      let highlight = highlights.get(original);
      if (!highlight) {
        highlight = original.clone();
        highlight.color.lerp(new Color(0x329ccd), 0.78);
        highlight.emissive.setHex(0x16415b);
        highlights.set(original, highlight);
      }
      key.material = highlight;
      held.push(() => {
        key.material = original;
      });
    }
    return () => held.forEach((restore) => restore());
  }, [parts, active, highlights]);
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
      dpr={[1.5, 2]}
      shadows={{ type: PCFShadowMap }}
      gl={{ alpha: true, antialias: true, toneMapping: NoToneMapping }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = SRGBColorSpace;
        gl.toneMappingExposure = 1;
        gl.setClearColor(0, 0);
        gl.domElement.addEventListener("webglcontextlost", failed, {
          once: true,
        });
      }}
    >
      <hemisphereLight intensity={0.56} groundColor="#808492" />
      <directionalLight
        position={[-1.4, 4, -1.8]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-0.36}
        shadow-camera-right={0.36}
        shadow-camera-top={0.31}
        shadow-camera-bottom={-0.31}
        shadow-camera-near={4}
        shadow-camera-far={6}
        shadow-normalBias={0.00035}
        shadow-bias={-0.0001}
        shadow-radius={1.6}
      />
      <directionalLight
        position={[1.5, 1.65, 4]}
        intensity={1.32}
        color="#f2f6ff"
      />
      <Suspense fallback={null}>
        <Model {...model} />
      </Suspense>
    </Canvas>
  );
}
