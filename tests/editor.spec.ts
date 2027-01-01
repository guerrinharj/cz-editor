import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const fixtures: number[][] = JSON.parse(readFileSync("tests/v6.json", "utf8"));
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
      await expect(page.locator(".instrumentStage")).toBeInViewport();
      if (
        await page.evaluate(
          () =>
            !!window.WebGL2RenderingContext &&
            !!document.createElement("canvas").getContext("webgl2"),
        )
      ) {
        await expect(page.locator("canvas[data-ready=true]")).toBeVisible();
      } else await expect(page.locator(".piano button")).toHaveCount(49);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector("main")!.scrollWidth <=
              document.querySelector("main")!.clientWidth + 1,
        ),
      ).toBe(true);
      // Test the rendered position, including any clipping by main, without
      // scrolling the knob into view as Playwright's click action would do.
      const layout = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const box = main.getBoundingClientRect();
        const visible = Array.from(
          main.querySelectorAll<HTMLElement>(".control"),
        ).filter((el) => el.offsetWidth > 0);
        const clipped = visible.filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.top < box.top - 1 ||
            r.bottom > box.bottom + 1 ||
            r.left < 0 ||
            r.right > innerWidth + 1
          );
        });
        return {
          clipped: clipped.map((el) => el.innerText),
          hiddenHeight: main.scrollHeight - main.clientHeight,
          graphs: [...document.querySelectorAll<HTMLElement>(".graph")]
            .filter((g) => g.offsetWidth)
            .map((g) => g.offsetHeight),
        };
      });
      const surface = await page
        .locator("nav .cap")
        .first()
        .evaluate((el) => getComputedStyle(el).boxShadow);
      expect(surface).not.toBe("none");
      expect(layout.clipped).toEqual([]);
      expect(layout.hiddenHeight).toBeLessThanOrEqual(1);
      expect(Math.min(...layout.graphs)).toBeGreaterThan(38);
      if (mode === "Analog") {
        await expect(
          page.locator(".params .knob:visible").first(),
        ).toBeInViewport({ ratio: 1 });
        if (width === 390) {
          await page.getByRole("button", { name: "Edit line 2" }).click();
          await expect(
            page.locator(".params .knob:visible").last(),
          ).toBeInViewport({ ratio: 1 });
          await page.getByRole("button", { name: "Edit line 1" }).click();
        }
      }
      await page.screenshot({
        path: info.outputPath(width + "-" + mode + ".png"),
      });
    }
  });
}
test("presets, edits, localStorage and SysEx bank", async ({ page }) => {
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
  await button("Save as copy").click();
  await expect(page.getByRole("status")).toContainText("saved");
  await page.reload();
  await expect(page.getByLabel("Preset", { exact: true })).toContainText(
    "My sound",
  );
  await page.locator("input[type=file]").setInputFiles({
    name: "bank.syx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(fixtures.flat()),
  });
  await button("bank 2").click();
  const pending = page.waitForEvent("download");
  await button("Export .syx").click();
  expect([...(await readFile(await (await pending).path()))]).toEqual(
    fixtures[1],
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
  await button("Hardware").click();
  await button("Connect MIDI").click();
  await page.getByLabel("Output").selectOption("out");
  await expect(
    page.getByRole("complementary", { name: "MIDI setup" }),
  ).toContainText("Memory Protect");
  await button("Dismiss").click();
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
      () => (window as unknown as { messages: number[][] }).messages,
    );
  await expect
    .poll(async () => (await messages()).filter((m) => m[0] === 240).length)
    .toBeGreaterThanOrEqual(3);
  await page.keyboard.down("a");
  if (await page.locator(".piano").count())
    await page.getByLabel("MIDI note 52").click();
  else {
    const canvas = page.locator("canvas[data-ready=true]");
    await expect(canvas).toBeVisible();
    const c = (await canvas.boundingBox())!;
    const zoom = Math.min(c.width / 0.686, c.height / 0.195);
    // White E3 at the front edge of its mesh, projected through the fixed camera.
    const x = c.x + c.width / 2 + (-0.287689655 + 9 * 0.02062069) * zoom;
    const y =
      c.y +
      c.height / 2 +
      ((0.082 * 0.68 - (0.048 - 0.034) * 0.74) / Math.hypot(0.68, 0.74)) * zoom;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 0.02062069 * zoom, y, { steps: 4 });
    await page.mouse.move(c.x, c.y - 4);
    await page.mouse.up();
    expect(await messages()).toEqual(
      expect.arrayContaining([
        [144, 53, 100],
        [128, 53, 0],
      ]),
    );
  }
  await page.keyboard.up("a");
  expect(await messages()).toEqual(
    expect.arrayContaining([
      [144, 48, 100],
      [128, 48, 0],
      [144, 52, 100],
      [128, 52, 0],
    ]),
  );
});

test("Virtual audio reaches Web Audio without MIDI and stops on Hardware", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const connect = AudioWorkletNode.prototype.connect;
    Object.defineProperty(AudioWorkletNode.prototype, "connect", {
      value: function (this: AudioWorkletNode, destination: AudioNode) {
        const analyser = this.context.createAnalyser();
        connect.call(this, analyser);
        Object.assign(window, { meter: analyser });
        return Reflect.apply(connect, this, [destination]);
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Virtual", exact: true }).click();
  await page.keyboard.down("a");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const meter = (window as Window & { meter?: AnalyserNode }).meter;
        if (!meter) return 0;
        const data = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(data);
        return Math.max(...data);
      }),
    )
    .toBeGreaterThan(0.005);
  // Measure successive periods at the actual worklet output, without retriggering.
  const pitch = () =>
    page.evaluate(() => {
      const meter = Reflect.get(window, "meter") as AnalyserNode;
      const data = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      const crossings: number[] = [];
      for (let i = 1; i < data.length; i++)
        if (data[i - 1] < 0 && data[i] >= 0)
          crossings.push(i - data[i] / (data[i] - data[i - 1]));
      return (
        (meter.context.sampleRate * (crossings.length - 1)) /
        (crossings.at(-1)! - crossings[0])
      );
    });
  await expect.poll(pitch).toBeCloseTo(131, 0);
  const dac = page.getByRole("button", { name: "DAC Lo-Fi", exact: true });
  await expect(dac).toHaveAttribute("aria-pressed", "false");
  await dac.click();
  await expect(dac).toHaveAttribute("aria-pressed", "true");
  await expect.poll(pitch).toBeCloseTo(131, 0);
  await dac.click();
  await page.getByRole("spinbutton", { name: "rate", exact: true }).fill("52");
  await page.getByRole("spinbutton", { name: "depth", exact: true }).fill("80");
  await expect
    .poll(async () => Math.abs((await pitch()) - 131))
    .toBeGreaterThan(6);
  await page.getByRole("spinbutton", { name: "depth", exact: true }).fill("0");
  await expect.poll(pitch).toBeCloseTo(131, 0);
  await page.getByRole("button", { name: "Hardware", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as Window & { meter?: AnalyserNode }).meter?.context.state,
      ),
    )
    .toBe("closed");
  await expect(dac).toHaveCount(0);
  await page.keyboard.up("a");
});

test("CZ input shows a waveform, monitors only on demand and closes on Virtual", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const out = ctx.createMediaStreamDestination();
      const tone = ctx.createOscillator();
      tone.connect(out);
      tone.start();
      Object.assign(window, { capture: out.stream });
      return out.stream;
    };
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Settings").click();
  await button("Hardware").click();
  await button("Connect audio").click();
  await expect(page.getByText("CZ · IN", { exact: true })).toBeVisible();
  await expect(button("Monitor")).toHaveAttribute("aria-pressed", "false");
  await button("Seamless").click();
  await expect(page.getByText(/Retrigger paused/)).toBeVisible();
  await button("Monitor").click();
  await expect(page.getByText(/Monitor blends/)).toBeVisible();
  await page.getByRole("slider", { name: "Crossfade" }).press("ArrowRight");
  await expect(page.getByText("Crossfade · 45 ms")).toBeVisible();
  await button("Synthesis").click();
  await button("Settings").click();
  await expect(button("Monitor")).toHaveAttribute("aria-pressed", "true");
  await button("Virtual").click();
  expect(await page.evaluate(() => Reflect.get(window, "capture").active)).toBe(
    false,
  );
});

test("incoming MIDI follows displayed octave and releases chords", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "WebGL2RenderingContext", {
      value: undefined,
    });
    const port = {
      id: "in",
      name: "Keys",
      state: "connected",
      onmidimessage: null,
    };
    Object.assign(window, { port });
    Object.defineProperty(navigator, "requestMIDIAccess", {
      value: async () => ({
        sysexEnabled: true,
        inputs: new Map([["in", port]]),
        outputs: new Map(),
      }),
    });
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Settings").click();
  await button("Hardware").click();
  await button("Connect MIDI").click();
  await page
    .getByRole("combobox", { name: "Input", exact: true })
    .selectOption("in");
  await button("+").click();
  const send = (...data: number[]) =>
    page.evaluate(
      (d) =>
        Reflect.get(window, "port").onmidimessage({ data: new Uint8Array(d) }),
      data,
    );
  await send(144, 60, 95);
  await send(144, 64, 80);
  await expect(button("MIDI note 60")).toHaveClass(/playing/);
  await expect(button("MIDI note 64")).toHaveClass(/playing/);
  await send(144, 60, 0);
  await expect(button("MIDI note 60")).not.toHaveClass(/playing/);
  await send(128, 64, 0);
  await expect(page.locator(".piano .playing")).toHaveCount(0);
});

test("Motion Rec replays knob changes and restores the original patch", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const depth = page.getByRole("slider", { name: "depth", exact: true });
  const initial = await depth.getAttribute("aria-valuenow");
  const target = initial === "99" ? "0" : "99";
  await button("Sequencer").click();
  await button("● Motion Rec").click();
  await depth.press(target === "99" ? "End" : "Home");
  await expect(depth).toHaveAttribute("aria-valuenow", target);
  await button("Sequencer").click();
  await button("■ Stop").click();
  await expect(depth).toHaveAttribute("aria-valuenow", initial!);
  await button("▶ Play").click();
  await expect(depth).toHaveAttribute("aria-valuenow", target);
  await button("Remove motion depth").click();
  await expect(depth).toHaveAttribute("aria-valuenow", initial!);
  await button("■ Stop").click();
});

test("mono routes only the selected channel to both ears and remembers audio until disconnected", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.permissions, "query", {
      value: async () => ({ state: "granted" }),
    });
    const original = AudioNode.prototype.connect;
    Object.defineProperty(AudioNode.prototype, "connect", {
      value: function (this: AudioNode, dest: AudioNode, ...args: number[]) {
        if (this instanceof GainNode && dest === this.context.destination) {
          const separator = this.context.createChannelSplitter(2);
          original.call(this, separator);
          const meters = [0, 1].map((i) => {
            const analyser = this.context.createAnalyser();
            separator.connect(analyser, i);
            return analyser;
          });
          Object.assign(window, { meters });
        }
        return Reflect.apply(original, this, [dest, ...args]);
      },
    });
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      // The synthetic line input has its own autoplay gate, unlike a physical interface.
      if (ctx.state === "suspended")
        window.addEventListener("click", () => void ctx.resume(), {
          once: true,
        });
      const out = ctx.createMediaStreamDestination(),
        merger = ctx.createChannelMerger(2),
        tone = ctx.createOscillator();
      tone.connect(merger, 0, 1);
      merger.connect(out);
      tone.start();
      const track = out.stream.getAudioTracks()[0];
      Object.defineProperty(track, "getSettings", {
        value: () => ({ channelCount: 2, deviceId: "interface-a" }),
      });
      Object.assign(window, { capture: out.stream });
      return out.stream;
    };
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const channel = page.getByLabel("Mono channel");
  const level = page.getByLabel("Monitor level", { exact: true });
  const audible = () =>
    page.evaluate(() =>
      Reflect.get(window, "meters").map((meter: AnalyserNode) => {
        const samples = new Float32Array(2048);
        meter.getFloatTimeDomainData(samples);
        return samples.some((s) => Math.abs(s) > 0.1);
      }),
    );
  await button("Hardware").click();
  await button("Settings").click();
  await button("Connect audio").click();
  await expect(level).toHaveValue("50");
  await button("Monitor").click();
  await expect.poll(audible).toEqual([false, false]);
  await channel.selectOption("1");
  await expect.poll(audible).toEqual([true, true]);
  await level.press("ArrowRight");
  await button("Virtual").click();
  await button("Hardware").click();
  await expect(channel).toHaveValue("1");
  await expect(button("Monitor")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(audible).toEqual([true, true]);
  await page.reload();
  await button("Settings").click();
  await expect(channel).toHaveValue("1");
  await expect(level).toHaveValue("51");
  await expect(button("Monitor")).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() =>
      page.evaluate(() => Reflect.get(window, "meters")[0].context.state),
    )
    .toBe("running");
  await expect.poll(audible).toEqual([true, true]);
  await button("Disconnect audio").click();
  await button("Virtual").click();
  await button("Hardware").click();
  await expect(button("Connect audio")).toBeVisible();
});

test("remember MIDI routes, keep sequencing on blur, restore after unplug and reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.permissions, "query", {
      value: async () => ({ state: "granted" }),
    });
    const input = { state: "connected", name: "CZ input", id: "input-1" };
    const output = {
      state: "connected",
      name: "CZ output",
      id: "output-1",
      send: () => {},
    };
    const access = {
      inputs: new Map([[input.id, input]]),
      outputs: new Map([[output.id, output]]),
      sysexEnabled: true,
    };
    Object.assign(window, { access, output });
    Object.defineProperty(navigator, "requestMIDIAccess", {
      value: async () => access,
    });
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const port = (name: string) =>
    page.getByRole("combobox", { name, exact: true });
  await button("Settings").click();
  await button("Hardware").click();
  await button("Connect MIDI").click();
  await port("Input").selectOption("input-1");
  await port("Output").selectOption("output-1");
  await button("Dismiss").click();
  await button("Sequencer").click();
  await button("▶ Play").click();
  await page.evaluate(() => {
    window.dispatchEvent(new Event("blur"));
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
  });
  await expect(button("▶ Play")).toHaveAttribute("aria-pressed", "true");
  await button("■ Stop").click();
  await button("Settings").click();
  const hotplug = (state: string) =>
    page.evaluate((value) => {
      Reflect.get(window, "output").state = value;
      Reflect.get(window, "access").onstatechange();
    }, state);
  await hotplug("disconnected");
  await expect(port("Output")).toHaveValue("");
  await hotplug("connected");
  await expect(port("Output")).toHaveValue("output-1");
  await page.reload();
  await button("Settings").click();
  await expect(port("Input")).toHaveValue("input-1");
  await expect(port("Output")).toHaveValue("output-1");
  await expect(button("Hardware")).toHaveAttribute("aria-pressed", "true");
  await button("Dismiss").click();
  await button("Disconnect MIDI").click();
  await page.reload();
  await button("Settings").click();
  await expect(button("Connect MIDI")).toBeVisible();
  await expect(port("Output")).toHaveValue("");
});

test("X and Z shift the playable octave once per press outside form fields", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "WebGL2RenderingContext", {
      value: undefined,
    }),
  );
  await page.goto("/");
  const octave = page.locator(".play > div").first();
  await expect(octave).toContainText("C3");
  await page.keyboard.down("x");
  await page.keyboard.down("x");
  await page.keyboard.up("x");
  await expect(octave).toContainText("C4");
  await page.keyboard.down("a");
  await expect(
    page.getByRole("button", { name: "MIDI note 60", exact: true }),
  ).toHaveClass(/playing/);
  await page.keyboard.press("z");
  await expect(octave).toContainText("C3");
  await expect(page.locator(".piano .playing")).toHaveCount(0);
  await page.keyboard.up("a");
  await page.keyboard.press("Control+z");
  await expect(octave).toContainText("C3");
  for (let i = 0; i < 5; i++) await page.keyboard.press("z");
  await expect(octave).toContainText("C0");
  for (let i = 0; i < 8; i++) await page.keyboard.press("x");
  await expect(octave).toContainText("C6");
  await page.locator("select:visible").first().press("z");
  await expect(octave).toContainText("C6");
});

test("restore remembered MIDI and audio before a gesture when permission queries are inconclusive", async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const [key, value] of Object.entries({
      hardware: 1,
      midi: 1,
      input: "keys",
      output: "synth",
      audio: 1,
      device: "line",
      monitor: 1,
      mono: 1,
      level: 63,
      channel: 3,
    }))
      localStorage.setItem("cz-editor.connection." + key, String(value));
    Object.defineProperty(navigator.permissions, "query", {
      value: async ({ name }: PermissionDescriptor) => {
        if (name === "microphone") throw new TypeError("unsupported");
        return { state: "prompt" };
      },
    });
    const counts = { midi: 0, audio: 0, send: 0 };
    Object.assign(window, { counts });
    Object.defineProperty(navigator, "requestMIDIAccess", {
      value: async () => {
        counts.midi++;
        return {
          sysexEnabled: true,
          inputs: new Map([["keys", { id: "keys", state: "connected" }]]),
          outputs: new Map([
            [
              "synth",
              { id: "synth", state: "connected", send: () => counts.send++ },
            ],
          ]),
        };
      },
    });
    const original = AudioContext.prototype.resume;
    let running = false;
    AudioContext.prototype.resume = function () {
      if (!navigator.userActivation.hasBeenActive)
        return new Promise<void>(() => {});
      running = true;
      this.dispatchEvent(new Event("statechange"));
      return original.call(this);
    };
    Object.defineProperty(AudioContext.prototype, "state", {
      get: () => (running ? "running" : "suspended"),
    });
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      counts.audio++;
      Object.assign(window, { constraints });
      const out = new AudioContext().createMediaStreamDestination();
      Object.defineProperty(out.stream.getAudioTracks()[0], "getSettings", {
        value: () => ({ deviceId: "line", channelCount: 2 }),
      });
      return out.stream;
    };
  });
  await page.goto("/");
  const counts = () => page.evaluate(() => Reflect.get(window, "counts"));
  await expect.poll(counts).toEqual({ midi: 1, audio: 1, send: 0 });
  await expect(page.getByText("TAP TO RESUME AUDIO")).toBeVisible();
  await expect(
    page.getByText("MIDI OUT · synth", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => Reflect.get(window, "constraints").audio.deviceId,
    ),
  ).toEqual({ exact: "line" });
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("TAP TO RESUME AUDIO")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("Mono channel")).toHaveValue("1");
  await expect(page.getByLabel("Monitor level", { exact: true })).toHaveValue(
    "63",
  );
  await expect(
    page.getByRole("button", { name: "Monitor", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("combobox", { name: "Input", exact: true }),
  ).toHaveValue("keys");
  expect(await counts()).toEqual({ midi: 1, audio: 1, send: 0 });
});

test("saved devices respect blocked permissions and reconnect on focus after permission is granted", async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const key of ["hardware", "midi", "audio"])
      localStorage.setItem("cz-editor.connection." + key, "1");
    const status = { state: "denied", requests: 0 };
    Object.assign(window, { statusCZ: status });
    Object.defineProperty(navigator.permissions, "query", {
      value: async () => status,
    });
    Object.defineProperty(navigator, "requestMIDIAccess", {
      value: async () => {
        status.requests++;
        return { sysexEnabled: true, inputs: new Map(), outputs: new Map() };
      },
    });
    navigator.mediaDevices.getUserMedia = async () => {
      status.requests++;
      return new AudioContext().createMediaStreamDestination().stream;
    };
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Settings").click();
  await expect(
    page.getByText(/Allow microphone access in your browser to restore audio/),
  ).toBeVisible();
  const requests = () =>
    page.evaluate(() => Reflect.get(window, "statusCZ").requests);
  expect(await requests()).toBe(0);
  await page.evaluate(() => {
    Reflect.get(window, "statusCZ").state = "granted";
    window.dispatchEvent(new Event("focus"));
  });
  await expect(button("Disconnect audio")).toBeVisible();
  await expect(button("Disconnect MIDI")).toBeVisible();
  expect(await requests()).toBe(2);
  await button("Disconnect audio").click();
  await button("Disconnect MIDI").click();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(button("Connect MIDI")).toBeVisible();
  await expect(button("Connect audio")).toBeVisible();
  expect(await requests()).toBe(2);
});

test("web navbar downloads the macOS plugin without leaving the editor", async ({
  page,
}) => {
  await page.goto("/");
  const link = page
    .getByRole("navigation", { name: "Editor" })
    .getByRole("link", { name: /Download plugin for macOS/ });
  for (const width of [
    1440, 1201, 1051, 900, 881, 768, 741, 740, 390, 381, 320,
  ]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(link).toBeInViewport({ ratio: 1 });
    expect(
      await page.locator("nav").evaluate((n) =>
        Array.from(n.querySelectorAll(".cap"))
          .filter((b) => b.scrollWidth > b.clientWidth + 1)
          .map((b) => b.textContent),
      ),
      String(width),
    ).toEqual([]);
  }
  const pending = page.waitForEvent("download");
  await link.click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(
    /^CZ-Editor-[\d.]+-macOS-arm64\.zip$/,
  );
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 4).toString("hex")).toBe("504b0304");
  for (const bundle of ["CZ Editor.component", "CZ Editor.vst3"])
    expect(bytes.includes(bundle + "/Contents/MacOS/CZ Editor")).toBe(true);
  await expect(page.getByLabel("Preset", { exact: true })).toHaveValue("0");
});
