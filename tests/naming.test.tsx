// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { render, fireEvent, within, waitFor } from "@testing-library/react";
import { Top, Library } from "../apps/web/src/components/Library";
import { bytes, ui, usePatch } from "../apps/web/src/store";
import { defaults, library } from "../apps/web/src/lib/storage";
test("save as copy and rename preserve original and SysEx in localStorage", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  ui({ ready: true });
  const before = bytes();
  const screen = render(
    <>
      <Top />
      <Library />
    </>,
  );
  function click(name: string) {
    fireEvent.click(screen.getByRole("button", { name }));
  }
  function enter(name: string) {
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Patch name"), {
      target: { value: name },
    });
    return dialog;
  }
  click("Save");
  expect(
    (enter("   ").getByText("Save as copy") as HTMLButtonElement).disabled,
  ).toBe(true);
  fireEvent.change(enter("  Órgão  ").getByLabelText("Category"), {
    target: { value: "Pad" },
  });
  fireEvent.click(within(screen.getByRole("dialog")).getByText("Save as copy"));
  await screen.findByRole("button", { name: "Rename Órgão" });
  expect((await library()).at(-1)?.category).toBe("Pad");
  click("Rename Órgão");
  const dialog = enter("Órgão II");
  fireEvent.change(dialog.getByLabelText("Category"), {
    target: { value: "Brass" },
  });
  fireEvent.click(dialog.getByText("Rename"));
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Rename Órgão II" }),
    ).toBeTruthy(),
  );
  const saved = await library();
  expect(saved).toHaveLength(defaults.length + 1);
  expect(saved[0].name).toBe("Init Tone");
  expect(saved.at(-1)?.name).toBe("Órgão II");
  expect(usePatch.getState().tone.name).toBe("Órgão II");
  expect(saved.at(-1)?.category).toBe("Brass");
  expect(saved[0].category).toBe("Keys");
  expect(screen.queryByLabelText("Category · Init Tone")).toBeNull();
  expect(screen.queryByLabelText("Rename Init Tone")).toBeNull();
  fireEvent.change(screen.getByLabelText("Category · Órgão II"), {
    target: { value: "FX" },
  });
  await waitFor(() =>
    expect(
      (screen.getByLabelText("Category · Órgão II") as HTMLSelectElement).value,
    ).toBe("FX"),
  );
  expect((await library()).at(-1)?.category).toBe("FX");
  expect(usePatch.getState().tone.category).toBe("FX");
  fireEvent.change(screen.getByLabelText("Filter category"), {
    target: { value: "FX" },
  });
  expect(screen.queryByLabelText("Duplicate Init Tone")).toBeNull();
  expect(screen.getByLabelText("Category · Órgão II")).toBeTruthy();
  expect(bytes()).toEqual(before);
});
