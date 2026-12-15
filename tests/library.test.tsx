// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import {
  render,
  fireEvent,
  waitFor,
  cleanup,
  within,
} from "@testing-library/react";
import { Library } from "../apps/web/src/components/Library";
import { ui, useUI, usePatch, bytes } from "../apps/web/src/store";
import {
  defaults,
  library,
  pack,
  unpack,
  libraryKey,
  isFactory,
} from "../apps/web/src/lib/storage";
import { Blob } from "node:buffer";

test("UI duplicates factory patches, exports both schemas and merges the same JSON twice", async () => {
  const downloads: Blob[] = [];
  vi.stubGlobal("Blob", Blob);
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL(blob: Blob) {
        downloads.push(blob);
        return "blob:test";
      }
      static revokeObjectURL() {}
    },
  );
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  ui({ ready: true, tones: await library() });
  const view = render(<Library />);
  const button = (name: string) => view.getByRole("button", { name });
  try {
    const original = bytes();
    expect(view.getByRole("heading", { name: /Factory Patches/ })).toBeTruthy();
    expect(view.getByRole("heading", { name: /User Patches/ })).toBeTruthy();
    expect(view.queryByText("Delete")).toBeNull();
    fireEvent.click(button("Duplicate Init Tone"));
    await view.findByText("Init Tone copy");
    const personal = usePatch.getState().tone;
    expect(personal.patch).not.toBe(defaults[0].patch);
    expect(isFactory(personal)).toBe(false);
    expect(bytes()).toEqual(original);
    expect(JSON.parse(localStorage.getItem(libraryKey)!).patches).toHaveLength(
      1,
    );
    fireEvent.click(button("Export Library"));
    fireEvent.click(button("Export Factory JSON"));
    const backup = JSON.parse(await downloads[0].text());
    const production = JSON.parse(await downloads[1].text());
    expect(backup.schemaVersion).toBe(1);
    expect(backup.patches).toEqual(pack([personal]));
    expect(pack(unpack(production))).toEqual(pack([...defaults, personal]));
    const file = {
      name: "legacy.json",
      text: async () =>
        JSON.stringify(pack([{ ...personal, name: "Conflicting ID" }])),
    };
    const upload = () =>
      fireEvent.change(view.getByLabelText("Library JSON"), {
        target: { files: [file] },
      });
    upload();
    await view.findByText("Conflicting ID");
    upload();
    await waitFor(() =>
      expect(useUI.getState().notice).toContain("already up to date"),
    );
    expect((await library()).length).toBe(defaults.length + 2);
    expect(usePatch.getState().tone).toBe(personal);
    const row = view.getByText("Conflicting ID").closest(".entry")!;
    expect(within(row as HTMLElement).getByText("Delete")).toBeTruthy();
  } finally {
    click.mockRestore();
    cleanup();
    vi.unstubAllGlobals();
  }
});
