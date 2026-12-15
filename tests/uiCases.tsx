import { render, fireEvent, cleanup } from "@testing-library/react";
import assert from "node:assert/strict";
import { App } from "../apps/web/src/App";
import { bytes, ui, usePatch, change } from "../apps/web/src/store";
import { defaults } from "../apps/web/src/lib/storage";
export function componentSuite(test: (name: string, run: () => void) => void) {
  test("DCO sequence, resonance restrictions and protection reminder", () => {
    ui({ tab: "Synthesis", native: false, notice: "" });
    change(defaults[0]);
    const view = render(<App />);
    try {
      const b = view.getAllByLabelText("B")[0];
      fireEvent.change(b, { target: { value: "2" } });
      const sum = view.getByLabelText("Sum · Sawtooth + Square");
      const result = sum.querySelectorAll("path")[1].getAttribute("d");
      assert.notEqual(
        result,
        view
          .getByLabelText("Sum · Sawtooth + Off")
          .querySelectorAll("path")[1]
          .getAttribute("d"),
      );
      const original = bytes();
      fireEvent.click(view.getAllByText("CZ A → B")[0]);
      assert.equal(view.getAllByLabelText("Sawtooth → Square").length, 1);
      assert.deepEqual(bytes(), original);
      fireEvent.change(b, { target: { value: "6" } });
      assert.equal(
        view.getAllByLabelText("A")[0].querySelectorAll("option").length,
        5,
      );
      const before = bytes();
      fireEvent.click(view.getByRole("button", { name: "Settings" }));
      assert.match(view.getByRole("note").textContent ?? "", /PROTECT to OFF/);
      assert.deepEqual(bytes(), before);
    } finally {
      cleanup();
    }
  });
  test("sequencer grid and virtual keyboard recording", () => {
    ui({ tab: "Sequencer", notice: "" });
    const view = render(<App />);
    try {
      fireEvent.click(view.getByText("● Step Rec"));
      fireEvent.keyDown(window, { key: "a", code: "KeyA" });
      fireEvent.keyUp(window, { key: "a", code: "KeyA" });
      assert.equal(view.getByText("Step 2").textContent, "Step 2");
      fireEvent.click(view.getByText("Tie"));
      fireEvent.click(view.getByText("Rest"));
      assert.ok(view.getByText("Step 4"));
      fireEvent.click(view.getByText("■ Stop"));
    } finally {
      cleanup();
    }
  });
  test("global scope remains mounted across tabs and tracks edits", () => {
    ui({ tab: "Synthesis", native: false, notice: "" });
    change(defaults[0]);
    const view = render(<App />);
    try {
      const scope = view.getByLabelText("Synth waveform preview");
      const before = scope.innerHTML;
      fireEvent.change(view.getByRole("spinbutton", { name: "depth" }), {
        target: { value: "55" },
      });
      assert.notEqual(scope.innerHTML, before);
      for (const tab of [
        "Modulation",
        "Sequencer",
        "Envelopes",
        "Patch Library",
        "Settings",
      ]) {
        fireEvent.click(view.getByRole("button", { name: tab }));
        assert.equal(view.getByLabelText("Synth waveform preview"), scope);
      }
    } finally {
      cleanup();
    }
  });
  test("analog / native, numeric, copy, keyboard adjustments and undo", () => {
    ui({ tab: "Synthesis", native: false, notice: "" });
    change(defaults[0]);
    const view = render(<App />);
    try {
      const before = bytes();
      fireEvent.click(view.getByText("Native"));
      assert.deepEqual(bytes(), before);
      fireEvent.change(view.getByLabelText("DCW Rate 1"), {
        target: { value: "72" },
      });
      assert.equal(usePatch.getState().tone.patch.lines[0].DCW.r[0], 72);
      fireEvent.click(view.getByText("Analog"));
      fireEvent.keyDown(view.getAllByRole("slider", { name: "Attack" })[0], {
        key: "ArrowUp",
      });
      assert.equal(usePatch.getState().tone.patch.lines[0].DCW.r[0], 70);
      fireEvent.click(view.getByText("Undo"));
      assert.equal(usePatch.getState().tone.patch.lines[0].DCW.r[0], 72);
      fireEvent.click(view.getAllByTitle("Copy envelope")[0]);
      assert.equal(usePatch.getState().tone.patch.lines[1].DCW.r[0], 72);
    } finally {
      cleanup();
    }
  });
  test("complex patches have ADSR immediately and keep native stages", () => {
    change(defaults[4]);
    ui({ tab: "Synthesis", native: false });
    const before = bytes(),
      view = render(<App />);
    try {
      for (const x of ["Settings", "Modulation", "Patch Library", "Envelopes"])
        fireEvent.click(view.getByRole("button", { name: x }));
      assert.deepEqual(bytes(), before);
      assert.equal(view.queryByText("Convert to ADSR"), null);
      const env = usePatch.getState().tone.patch.lines[0].DCW;
      fireEvent.keyDown(view.getAllByRole("slider", { name: "Attack" })[0], {
        key: env.r[0] ? "End" : "Home",
      });
      const edited = usePatch.getState().tone.patch.lines[0].DCW;
      assert.deepEqual({ ...edited, r: env.r }, env);
      assert.deepEqual(edited.r.slice(1), env.r.slice(1));
      assert.notDeepEqual(bytes(), before);
      fireEvent.click(view.getByText("Undo"));
      assert.deepEqual(bytes(), before);
    } finally {
      cleanup();
    }
  });
}
