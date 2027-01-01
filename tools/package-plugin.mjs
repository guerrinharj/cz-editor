import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const release = "native/build/CZEditor_artefacts/Release";
const output = "apps/web/public/downloads";
const version = "1.0.0";
const name = `CZ-Editor-${version}-macOS-arm64`;
const work = mkdtempSync(join(tmpdir(), "cz-release-"));
const folder = join(work, name);
const archive = join(work, name + ".zip");
try {
  mkdirSync(folder);
  for (const [format, bundle] of [
    ["VST3", "CZ Editor.vst3"],
    ["AU", "CZ Editor.component"],
  ]) {
    const source = join(release, format, bundle);
    const plist = join(source, "Contents/Info.plist");
    const actual = execFileSync(
      "plutil",
      ["-extract", "CFBundleShortVersionString", "raw", plist],
      { encoding: "utf8" },
    ).trim();
    if (actual !== version)
      throw Error("Check the plugin version before packaging " + bundle);
    execFileSync("lipo", [
      join(source, "Contents/MacOS/CZ Editor"),
      "-verify_arch",
      "arm64",
    ]);
    execFileSync("codesign", ["--verify", "--strict", source]);
    execFileSync("ditto", ["--norsrc", source, join(folder, bundle)]);
  }
  copyFileSync(
    "apps/web/public/fonts/michroma/OFL.txt",
    join(folder, "Michroma-OFL.txt"),
  );
  writeFileSync(
    join(folder, "Installation.txt"),
    `CZ Editor ${version} for macOS on Apple silicon

This build is ad-hoc signed and has not been notarized by Apple.
macOS may block downloaded plugins. It is not an Intel or Windows build.

1. Quit your DAW. In Finder, press Shift-Command-G and paste the folder
   path for the format you use. Copy the entire matching bundle there.

   VST3    CZ Editor.vst3
           ~/Library/Audio/Plug-Ins/VST3/

   AU      CZ Editor.component
           ~/Library/Audio/Plug-Ins/Components/

2. Reopen your DAW and rescan plugins if needed. Add CZ Editor as an
   instrument on a MIDI track. You only need one format per track.

3. Pick a preset on the LCD. To bring a web patch into your project,
   use Export .syx in the browser, then Import in the plugin.
`,
  );
  execFileSync("ditto", [
    "-c",
    "-k",
    "--norsrc",
    "--keepParent",
    folder,
    archive,
  ]);
  mkdirSync(output, { recursive: true });
  copyFileSync(archive, join(output, name + ".zip"));
} finally {
  rmSync(work, { recursive: true, force: true });
}
