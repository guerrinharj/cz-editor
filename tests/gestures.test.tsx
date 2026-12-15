// @vitest-environment jsdom
import { test, expect } from "vitest";
import { fireEvent, render, cleanup } from "@testing-library/react";
import { OrthographicCamera, Object3D } from "three";
import {
  controls,
  amplitude,
} from "../apps/web/src/components/instrument/gestures";
import { Instrument } from "../apps/web/src/components/instrument/Instrument";
import {
  source,
  wire,
  useMidi,
  usePatch,
  midi,
  route,
  panic,
  historyMove,
  ui,
} from "../apps/web/src/store";

test("canvas input · multitouch, drag, pitch return, fader, undo and preset", () => {
  const messages: number[][] = [];
  const out = {
    id: "o",
    state: "connected",
    send: (d: number[]) => messages.push(d),
  } as MIDIOutput;
  midi({ outputs: [out], live: false });
  source(false);
  route("o", 0);
  const canvas = document.createElement("canvas");
  canvas.setPointerCapture = () => {};
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 800, 220);
  document.body.append(canvas);
  const part = new Object3D();
  const remove = controls(canvas, new OrthographicCamera(), {
    keys: new Map(),
    hit: () => part,
  });
  function pointer(
    name: string,
    type: string,
    id: number,
    y = 100,
    target: EventTarget = canvas,
  ) {
    part.name = name;
    target.dispatchEvent(
      Object.assign(
        new MouseEvent(type, { clientX: 250, clientY: y, bubbles: true }),
        { pointerId: id },
      ),
    );
  }
  try {
    pointer("key_midi_036", "pointerdown", 1);
    pointer("key_midi_040", "pointerdown", 2);
    pointer("key_midi_037", "pointermove", 1);
    pointer("", "pointerup", 1, 0, window);
    pointer("", "pointercancel", 2, 0, window);
    expect(messages).toEqual([
      [144, 36, 100],
      [144, 40, 100],
      [128, 36, 0],
      [144, 37, 100],
      [128, 37, 0],
      [128, 40, 0],
    ]);
    pointer("pitch_bend", "pointerdown", 3);
    pointer("", "pointermove", 3, 60);
    expect(useMidi.getState().bend).toBe(16383);
    pointer("", "pointerup", 3);
    expect(messages.at(-1)).toEqual([224, 0, 64]);
    const before = usePatch.getState().tone.patch;
    pointer("volume_fader", "pointerdown", 4);
    pointer("", "pointermove", 4, 145);
    pointer("", "pointerup", 4);
    expect(amplitude(usePatch.getState().tone.patch)).toBe(0);
    expect(messages.some((m) => m[0] === 176 && m[1] === 7)).toBe(false);
    pointer("volume_fader", "pointerdown", 5);
    pointer("", "pointermove", 5, 55);
    pointer("", "pointerup", 5);
    expect(usePatch.getState().tone.patch).toEqual(before);
    historyMove();
    expect(amplitude(usePatch.getState().tone.patch)).toBe(0);
    historyMove();
    pointer("preset_label_2", "pointerdown", 6);
    expect(usePatch.getState().tone.name).toBe("Soft Jazz Lead");
    for (let n = 48; n <= 52; n++) wire.on(n, "q" + n);
    expect(wire.notes.size).toBe(4);
  } finally {
    remove();
    canvas.remove();
    panic();
    route("", 0);
    midi({ outputs: [], live: true });
  }
});
test("fallback · QWERTY, text input, octave, tab switch and blur", () => {
  const view = render(<Instrument />);
  try {
    expect(view.getAllByRole("button")).toHaveLength(49);
    const input = document.createElement("input");
    document.body.append(input);
    fireEvent.keyDown(input, { code: "KeyA", key: "a" });
    expect(useMidi.getState().local).toEqual([]);
    input.remove();
    fireEvent.keyDown(window, { code: "KeyA", key: "a" });
    expect(
      view.getByLabelText("MIDI note 48").classList.contains("playing"),
    ).toBe(true);
    fireEvent.blur(window);
    expect(useMidi.getState().local).toEqual([]);
    midi({ oct: 60 });
    fireEvent.keyDown(window, { code: "KeyA", key: "a" });
    expect(useMidi.getState().local).toEqual([60]);
    ui({ tab: "Settings" });
    expect(useMidi.getState().local).toEqual([]);
  } finally {
    cleanup();
    midi({ oct: 48 });
  }
});
