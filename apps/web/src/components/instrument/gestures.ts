import type { OrthographicCamera } from "three";
import {
  begin,
  recall,
  edit,
  finish,
  pitch,
  ui,
  useMidi,
  usePatch,
  useUI,
} from "../../store";
import { clamp, type Patch } from "@cz/cz-core/model";
import { midiFromKey, movePointer } from "./playing";
import type { getParts } from "@cz/ui/geometry";
// Retain the unscaled shape across successive drags, including a full fade to zero.
const originals = new WeakMap<Patch, Patch>();
export function amplitude(p: Patch) {
  return Math.max(...p.lines.flatMap((l) => l.DCA.l.slice(0, l.DCA.e)), 0);
}
export function controls(
  canvas: HTMLCanvasElement,
  camera: OrthographicCamera,
  parts: ReturnType<typeof getParts>,
) {
  canvas.dataset.ready = "true";
  const gestures = new Map<number, { kind: string; y: number; start: Patch }>();
  const hit = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    return parts.hit(
      camera,
      (2 * (e.clientX - b.left)) / b.width - 1,
      1 - (2 * (e.clientY - b.top)) / b.height,
    )?.name;
  };
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    const name = hit(e);
    if (!name) return;
    e.preventDefault();
    const n = midiFromKey(name);
    if (n === undefined && name !== "pitch_bend" && name !== "volume_fader") {
      const slot = name.startsWith("button")
        ? Number(name.slice(-2)) - 9
        : Number(name.slice(-1)) - 1;
      const tone = useUI.getState().tones[slot];
      if (tone) recall(tone);
      else
        ui({
          notice:
            "Empty preset slot " +
            (slot + 1) +
            " · Save a patch in the library",
        });
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    gestures.set(e.pointerId, {
      kind: n === undefined ? name : "key",
      y: e.clientY,
      start: usePatch.getState().tone.patch,
    });
    if (n !== undefined) movePointer(e.pointerId, n);
    if (name === "volume_fader") {
      begin();
      canvas.title = "DCA levels · edits both lines";
    }
  }
  function move(e: PointerEvent) {
    const g = gestures.get(e.pointerId);
    if (!g) {
      const name = hit(e);
      canvas.style.cursor = name ? "pointer" : "default";
      canvas.title =
        name === "volume_fader"
          ? "DCA levels · edits both lines"
          : name === "pitch_bend"
            ? "Pitch bend"
            : name?.startsWith("key_")
              ? "MIDI " + (Number(name.slice(-3)) + useMidi.getState().oct - 48)
              : "";
      return;
    }
    const delta = (g.y - e.clientY) / Math.max(32, canvas.clientHeight * 0.22);
    if (g.kind === "key") movePointer(e.pointerId, midiFromKey(hit(e) ?? ""));
    else if (g.kind === "pitch_bend")
      pitch(clamp(8192 + delta * 8192, 0, 16383));
    else {
      const source = originals.get(g.start) ?? g.start;
      const peak = amplitude(source),
        level = clamp(amplitude(g.start) + delta * 99);
      edit((p) =>
        p.lines.forEach((line, i) => {
          const original = source.lines[i].DCA;
          for (let j = 0; j < line.DCA.e; j++) {
            line.DCA.l[j] = peak
              ? clamp((original.l[j] * level) / peak)
              : j === 0
                ? level
                : 0;
          }
        }),
      );
      originals.set(usePatch.getState().tone.patch, source);
    }
  }
  function release(id: number) {
    const g = gestures.get(id);
    if (!g) return;
    gestures.delete(id);
    if (g.kind === "key") movePointer(id);
    if (g.kind === "pitch_bend") pitch(8192);
    if (g.kind === "volume_fader") finish();
  }
  const up = (e: PointerEvent) => release(e.pointerId);
  const clear = () => {
    for (const id of gestures.keys()) release(id);
  };
  const tabs = useUI.subscribe((s, last) => {
    if (s.tab !== last.tab) clear();
  });
  const unsubscribe = useMidi.subscribe((s, last) => {
    if (s.resetCount !== last.resetCount) clear();
  });
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("lostpointercapture", up);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  return () => {
    delete canvas.dataset.ready;
    tabs();
    unsubscribe();
    clear();
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("lostpointercapture", up);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", up, true);
  };
}
