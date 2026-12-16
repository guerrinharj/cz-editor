import { expect, test } from "@playwright/test";

test.use({
  launchOptions: {
    args: [
      "--enable-unsafe-swiftshader",
      "--use-gl=angle",
      "--use-angle=swiftshader",
    ],
  },
});
test("CZ WebGL · renders on demand, accepts notes and resizes", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const models: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith(".glb")) models.push(new URL(r.url()).pathname);
  });
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const clear = proto.clear;
    let frames = 0;
    proto.clear = function (mask) {
      if (mask & this.COLOR_BUFFER_BIT) frames++;
      clear.call(this, mask);
    };
    Object.defineProperty(window, "czFrames", { get: () => frames });
  });
  await page.goto("/");
  const surface = page.locator(".instrumentStage");
  const canvas = surface.locator("canvas[data-ready=true]");
  const frames = () =>
    page.evaluate(() => Reflect.get(window, "czFrames") as number);
  await expect(canvas).toBeVisible({ timeout: 12000 });
  await expect.poll(frames).toBeGreaterThan(0);
  // Sweep the white and black key rows through the real pointer handler.
  const notes = await canvas.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const hits = new Set<number>();
    for (const y of [0.57, 0.73]) {
      for (let x = 0; x < box.width; x += 3) {
        el.dispatchEvent(
          new PointerEvent("pointermove", {
            clientX: box.left + x,
            clientY: box.top + box.height * y,
          }),
        );
        const label = el.getAttribute("title");
        if (label?.startsWith("MIDI ")) hits.add(Number(label.slice(5)));
      }
    }
    return [...hits].sort((a, b) => a - b);
  });
  expect(notes).toEqual(Array.from({ length: 49 }, (_, i) => 36 + i));
  await page.screenshot({ path: info.outputPath("desktop.png") });
  const resting = await surface.screenshot({
    path: info.outputPath("instrument.png"),
  });
  await page.keyboard.down("a");
  await page.keyboard.down("w");
  const held = await surface.screenshot({ path: info.outputPath("held.png") });
  expect(held.equals(resting)).toBe(false);
  await page.keyboard.up("w");
  await page.keyboard.up("a");
  await expect
    .poll(async () => (await surface.screenshot()).equals(resting))
    .toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await canvas.boundingBox())?.width).toBe(390);
  await page.waitForTimeout(800);
  const idle = await frames();
  await page.waitForTimeout(350);
  expect(await frames()).toBe(idle);
  await page.screenshot({ path: info.outputPath("mobile.png") });
  expect(models).toEqual(["/models/casio_cz101_v2.glb"]);
  expect(errors).toEqual([]);
});
