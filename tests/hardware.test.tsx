// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, fireEvent, cleanup, within } from "@testing-library/react";
import { App } from "../apps/web/src/App";
import { matrixPath } from "@cz/ui/Matrix";
import { ui, bytes, change } from "../apps/web/src/store";
import { defaults } from "../apps/web/src/lib/storage";
afterEach(cleanup);
test("physical selectors update their LEDs without modifying the timbre", () => {
  ui({ tab: "Synthesis", native: false });
  const view = render(<App />);
  const before = bytes();
  for (const name of ["Edit line 2", "Native", "Analog", "Edit line 1"]) {
    const button = view.getByRole("button", { name });
    fireEvent.click(button);
    expect(button.querySelector(".lamp")?.getAttribute("data-lit")).toBe(
      "true",
    );
    expect(bytes()).toEqual(before);
  }
  expect(
    view.container.querySelector(".workspace")?.getAttribute("data-line"),
  ).toBe("0");
});
test("knob ticks and numerical readout share keyboard, wheel and reset edits", () => {
  ui({ tab: "Synthesis", native: false });
  change(defaults[0]);
  const view = render(<App />);
  const controls = within(view.getByLabelText("Line 1 envelope"));
  const knob = controls.getByRole("slider", { name: "Attack" });
  const readout = controls.getByRole("spinbutton", {
    name: "Attack",
  }) as HTMLInputElement;
  expect(knob.querySelectorAll("svg path")).toHaveLength(11);
  fireEvent.keyDown(knob, { key: "ArrowUp", shiftKey: true });
  expect(readout.value).toBe("1");
  fireEvent.wheel(knob, { deltaY: -1 });
  expect(readout.value).toBe("4");
  fireEvent.doubleClick(knob);
  expect(readout.value).toBe("0");
});
test("LCD alphabet, digits and live preset synchronization", () => {
  const symbols = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"].map(matrixPath);
  expect(new Set(symbols).size).toBe(symbols.length);
  expect(matrixPath("Ó")).toBe(matrixPath("O"));
  change(defaults[0]);
  const view = render(<App />);
  fireEvent.change(view.getByLabelText("Preset"), {
    target: { value: defaults[1].id },
  });
  const display = view.container.querySelectorAll(".patchDisplay .matrix path");
  expect(display[1].getAttribute("d")).toBe(matrixPath(defaults[1].name));
});

test("sound source LED and real waveform tap follow the virtual output", async () => {
  const { vi } = await import("vitest");
  const { virtual, midi } = await import("../apps/web/src/store");
  vi.useFakeTimers();
  const tap = vi.spyOn(virtual, "waveform").mockImplementation((samples) => {
    samples.fill(0.125);
    return true;
  });
  const { act } = await import("@testing-library/react");
  try {
    const view = render(<App />);
    const btn = view.getByRole("button", { name: "Virtual" });
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    const svg = view.getByRole("img", { name: "Synth waveform preview" });
    act(() => midi({ local: [60] }));
    act(() => {
      vi.advanceTimersByTime(45);
    });
    act(() => {
      vi.advanceTimersByTime(45);
    });
    expect(
      svg.querySelector('path[stroke="currentColor"]')?.getAttribute("d"),
    ).toContain("M0 4.0");
    fireEvent.click(view.getByRole("button", { name: "Hardware" }));
    act(() => {
      vi.advanceTimersByTime(45);
    });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
  } finally {
    tap.mockRestore();
    midi({ virtual: true, local: [] });
    vi.useRealTimers();
  }
});
