import {
  Component,
  memo,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { host, useMidi, panic, shiftOctave, useUI } from "../../store";
import {
  keyNumbers,
  movePointer,
  playing,
  qwerty,
  transposed,
} from "./playing";

const Stage = lazy(() => import("./Stage"));
function supportsWebGL() {
  try {
    if (!window.WebGL2RenderingContext) return false;
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Fallback /> : this.props.children;
  }
}
export function useKeys() {
  const oct = useMidi((s) => s.oct),
    local = useMidi((s) => s.local),
    notes = useMidi((s) => s.notes),
    external = useMidi((s) => s.external);
  return new Set([...external, ...local, ...notes].map((n) => n - oct + 48));
}
function Fallback() {
  const active = useKeys(),
    oct = useMidi((s) => s.oct);
  let white = 0;
  return (
    <div
      className="piano"
      onPointerDown={(e) => {
        const raw = (e.target as HTMLElement).dataset.key;
        if (!raw) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        movePointer(e.pointerId, +raw);
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const raw = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.getAttribute("data-key");
        movePointer(e.pointerId, raw ? +raw : undefined);
      }}
      onLostPointerCapture={(e) => movePointer(e.pointerId)}
    >
      {keyNumbers.map((k) => {
        const n = transposed(k, oct),
          black = [1, 3, 6, 8, 10].includes(k % 12);
        if (!black) white++;
        return (
          <button
            key={k}
            data-key={k}
            aria-label={"MIDI note " + n}
            className={
              (black ? "black " : "") + (active.has(k) ? "playing" : "")
            }
            style={black ? { left: ((white - 0.31) / 29) * 100 + "%" } : {}}
            onKeyDown={(e) => {
              if (e.key === " " && !e.repeat) playing.move("space", n);
            }}
            onKeyUp={() => playing.move("space")}
            onBlur={() => playing.move("space")}
          >
            {k % 12 === 0 ? "C" + (n / 12 - 1) : ""}
          </button>
        );
      })}
    </div>
  );
}
export const Instrument = memo(function Instrument() {
  const [webgl, setWebgl] = useState(supportsWebGL);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,select,textarea,[contenteditable]"))
      )
        return;
      const key = e.key.toLowerCase();
      if (key === "x" || key === "z") {
        e.preventDefault();
        shiftOctave(key === "x" ? 1 : -1);
        return;
      }
      const i = qwerty.indexOf(key);
      if (i >= 0) playing.move(e.code, useMidi.getState().oct + i);
    };
    const up = (e: KeyboardEvent) => playing.move(e.code);
    const stop = () => {
      playing.release();
      if (!host) panic();
    };
    const releaseLocal = () => playing.release();
    const visibility = () => {
      if (document.hidden) releaseLocal();
    };
    const release = (e: PointerEvent) => movePointer(e.pointerId);
    const stopOnTab = useUI.subscribe((s, prev) => {
      if (s.tab !== prev.tab) playing.release();
    });
    const unsubscribe = useMidi.subscribe((s, last) => {
      if (s.resetCount !== last.resetCount) playing.release();
    });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", releaseLocal);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stopOnTab();
      unsubscribe();
      playing.release();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", releaseLocal);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return (
    <div className="instrumentStage" aria-label="CZ-101" role="group">
      {webgl ? (
        <Boundary>
          <Suspense fallback={<Fallback />}>
            <Stage
              failed={() => {
                playing.release();
                setWebgl(false);
              }}
            />
          </Suspense>
        </Boundary>
      ) : (
        <Fallback />
      )}
    </div>
  );
});
