import { test, expect } from "@playwright/test";
import fixtures from "./v6.json";
import { readFile } from "node:fs/promises";
for (const [width, height] of [
  [1920, 1080],
  [1440, 900],
  [1280, 800],
  [390, 844],
]) {
  test("layout " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByLabel("Preset", { exact: true })).toHaveValue("0");
    for (const mode of ["Analog", "Native"]) {
      await page.getByRole("button", { name: mode, exact: true }).click();
      await expect(page.getByLabel("MIDI note 48")).toBeInViewport();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector("main")!.scrollWidth <=
              document.querySelector("main")!.clientWidth + 1
        )
      ).toBe(true);
      await page.screenshot({
        path: info.outputPath(width + "-" + mode + ".png"),
      });
    }
  });
}
test("presets, edits, IndexedDB and SysEx bank", async ({ page }) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByLabel("Preset", { exact: true }).selectOption("1");
  await button("Envelopes").click();
  await page.getByRole("slider", { name: "Attack" }).first().press("ArrowUp");
  await button("Native").click();
  await expect(page.getByLabel("DCW Rate 1")).toHaveValue("83");
  await page.getByLabel("DCW Rate 1").fill("55");
  await button("Patch Library").click();
  await page.getByLabel("Patch name").fill("My sound");
  await button("Save patch").click();
  await expect(page.getByRole("status")).toContainText("saved");
  await page.reload();
  await expect(page.getByLabel("Preset", { exact: true })).toContainText(
    "My sound"
  );
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "bank.syx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(fixtures.flat()),
    });
  await button("bank 2").click();
  const pending = page.waitForEvent("download");
  await button("Export .syx").click();
  expect([...(await readFile(await (await pending).path()))]).toEqual(
    fixtures[1]
  );
});
test("Web MIDI live send, drag and polyphonic keyboard", async ({ page }) => {
  await page.addInitScript(() => {
    const messages: number[][] = [];
    Object.assign(window, { messages });
    Object.defineProperty(navigator, "requestMIDIAccess", {
      value: async () => ({
        sysexEnabled: true,
        inputs: new Map(),
        outputs: new Map([
          [
            "out",
            {
              name: "Test port",
              state: "connected",
              id: "out",
              send: (data: number[]) => messages.push(data),
            },
          ],
        ]),
      }),
    });
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Settings").click();
  await button("Connect MIDI").click();
  await page.getByLabel("Output").selectOption("out");
  await button("Modulation").click();
  await button("Synthesis").click();
  const knob = page.getByRole("slider", { name: "Attack" }).first();
  const box = (await knob.boundingBox())!;
  await page.mouse.move(box.x + 15, box.y + 15);
  await page.mouse.down();
  for (let i = 1; i < 7; i++) {
    await page.mouse.move(box.x + 15, box.y + 15 - i * 8);
    await page.waitForTimeout(100);
  }
  await page.mouse.up();
  const messages = () =>
    page.evaluate(
      () => (window as unknown as { messages: number[][] }).messages
    );
  await expect
    .poll(async () => (await messages()).filter((m) => m[0] === 240).length)
    .toBeGreaterThanOrEqual(3);
  await page.keyboard.down("a");
  await page.getByLabel("MIDI note 52").click();
  await page.keyboard.up("a");
  expect(await messages()).toEqual(
    expect.arrayContaining([
      [144, 48, 100],
      [128, 48, 0],
      [144, 52, 100],
      [128, 52, 0],
    ])
  );
});
