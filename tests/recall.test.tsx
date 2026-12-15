// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { test, expect, vi } from "vitest";
import { render, fireEvent, act, cleanup } from "@testing-library/react";
import { App } from "../apps/web/src/App";
import { defaults, library, raw } from "../apps/web/src/lib/storage";
import { frame } from "@cz/sysex/codec";
import {
  ui,
  useUI,
  bytes,
  edit,
  virtual,
  source,
  midi,
  route,
  recall,
  wire,
} from "../apps/web/src/store";

test("click a reopened library patch, then restore its saved values from the LCD after editing", async () => {
  const saved = { ...defaults[3], id: "custom", name: "Meu baixo" };
  await library([...defaults, saved]);
  const tones = await library();
  ui({ tones, tab: "Patch Library", ready: true });
  const view = render(<App />);
  const load = vi.spyOn(virtual, "loadPatch");
  try {
    fireEvent.click(view.getByRole("button", { name: saved.name }));
    expect(useUI.getState().tab).toBe("Synthesis");
    expect(load).toHaveBeenCalledWith(tones.at(-1)?.patch);
    const lcd = view.getByLabelText("Preset") as HTMLSelectElement;
    expect(lcd.value).toBe("custom");
    const original = frame(raw(saved));
    expect(bytes()).toEqual(original);
    act(() => edit((p) => (p.fine = 37)));
    expect(bytes()).not.toEqual(original);
    expect(lcd.value).not.toBe("custom");
    fireEvent.change(lcd, { target: { value: "custom" } });
    expect(bytes()).toEqual(original);
    expect(lcd.value).toBe("custom");
  } finally {
    load.mockRestore();
    cleanup();
  }
});

test("hardware recall can resend the selected patch but respects Live Send off", () => {
  const sent: number[][] = [];
  source(false);
  midi({
    outputs: [
      {
        id: "out",
        state: "connected",
        send: (d: number[]) => sent.push(d),
      } as MIDIOutput,
    ],
    live: false,
  });
  route("out", 0);
  try {
    recall(defaults[1]);
    expect(sent).toHaveLength(0);
    midi({ live: true });
    recall(defaults[1]);
    const expected = raw(defaults[1]);
    expected.set([32, 33, 0, 48, 224, 8, 5, 6, 0], 5);
    expect(sent).toEqual([[...frame(expected)]]);
    expect(wire.scheduler.playing()).toBe(false);
  } finally {
    route("", 0);
  }
});
