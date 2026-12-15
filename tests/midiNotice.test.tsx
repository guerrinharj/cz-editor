// @vitest-environment jsdom
import { expect, test } from "vitest";
import { render, fireEvent, act, cleanup } from "@testing-library/react";
import { MidiNotice } from "../apps/web/src/components/MidiNotice";
import { midi, route, useMidi } from "../apps/web/src/store";

test("port selection suggests Hardware, warns on activation and resets after disconnect", () => {
  const sent: number[][] = [];
  midi({
    outputs: [
      {
        id: "out",
        name: "USB MIDI",
        state: "connected",
        send: (d: number[]) => sent.push(d),
      } as MIDIOutput,
    ],
  });
  const view = render(<MidiNotice />);
  try {
    act(() => route("out", 0));
    expect(view.getByText(/USB MIDI/)).toBeTruthy();
    fireEvent.click(view.getByText("Dismiss"));
    expect(view.queryByRole("status")).toBeNull();
    act(() => midi({ input: "in" }));
    expect(useMidi.getState().virtual).toBe(true);
    expect(sent).toHaveLength(0);
    fireEvent.click(view.getByText("Switch to Hardware"));
    expect(useMidi.getState().virtual).toBe(false);
    expect(sent[0][0]).toBe(240);
    expect(view.getByText("Memory Protect")).toBeTruthy();
    fireEvent.click(view.getByText("Dismiss"));
    act(() => route("", 0));
    expect(view.queryByRole("status")).toBeNull();
    act(() => route("out", 0));
    expect(view.getByText(/Hardware is active/)).toBeTruthy();
  } finally {
    cleanup();
    route("", 0);
  }
});
