import { render, fireEvent, cleanup } from "@testing-library/react";
import assert from "node:assert/strict";
import { App } from "../src/App";
import { bytes, ui, usePatch, change } from "../src/store";
import { defaults } from "../src/lib/storage";
export function componentSuite(test: (name: string, run: () => void) => void) {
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
  test("navigation preserves complex patch until explicit conversion", () => {
    change(defaults[4]);
    ui({ tab: "Synthesis", native: false });
    const before = bytes(),
      view = render(<App />);
    try {
      for (const x of ["Settings", "Modulation", "Patch Library", "Envelopes"])
        fireEvent.click(view.getByRole("button", { name: x }));
      assert.deepEqual(bytes(), before);
      fireEvent.click(view.getAllByText("Convert to ADSR")[0]);
      assert.notDeepEqual(bytes(), before);
      fireEvent.click(view.getByText("Undo"));
      assert.deepEqual(bytes(), before);
    } finally {
      cleanup();
    }
  });
}
