# CZ Editor for macOS

CZ Editor is a software instrument. Add it to a MIDI or instrument track, choose a sound on the LCD, then play from the host or the editor keyboard. Host MIDI accepts all channels. Sound is mono, copied to both outputs on stereo tracks. The editor and standalone application use the same native processing code.

## Build and install

The tested target is Apple silicon. Use macOS with WebKit, Apple command-line tools, CMake 3.24 or newer, Ninja and the Node toolchain described in [Architecture](ARCHITECTURE.md). From the repository root run

```sh
npm ci
npm run plugin
```

The first native configuration downloads JUCE 8.0.12 from its pinned source archive. To use an existing checkout, run `npm run plugin:ui`, then configure once with `cmake -S native -B native/build -G Ninja -DCMAKE_BUILD_TYPE=Release -DFETCHCONTENT_SOURCE_DIR_JUCE=/absolute/path/to/JUCE`. Subsequent builds reuse the CMake cache. The web build and service worker remain independent.

Look under `native/build/CZEditor_artefacts/Release`. Close the host before updating installed bundles. Copy each complete bundle to the corresponding location and rescan plugins or reopen the host.

| Build output | Per-user destination |
| --- | --- |
| VST3/CZ Editor.vst3 | ~/Library/Audio/Plug-Ins/VST3/ |
| AU/CZ Editor.component | ~/Library/Audio/Plug-Ins/Components/ |
| Standalone/CZ Editor.app | Run directly or copy to ~/Applications/ |

Builds are ad-hoc signed for local use. The build never overwrites an installed copy. Public release still needs a licensing review for JUCE and bundled assets, distribution signing and notarization.

## Web download

After validating the native build, run `npm run package:plugin` on macOS to refresh the versioned ZIP in `apps/web/public/downloads`. The script verifies the architecture, version and signatures before packaging VST3, AU and installation instructions. For a new version, update the version in `tools/package-plugin.mjs` and the navbar URL in `apps/web/src/App.tsx` together. Include the ZIP in the web deployment. The web build copies it to `dist/downloads` without requiring JUCE. The service worker leaves downloads to the browser.

## Use

- The native engine follows the [web audio model](../AUDIO.md). Use Analog or Native to edit the same patch. The DAW exposes 127 integer patch parameters. Analog gestures can affect multiple automation lanes. Host parameter values are sampled at block boundaries.
- The project stores the active tone, original bytes, per-instance library, pattern, tuning, glide and DAC Lo-Fi. Use library JSON or SysEx files to move sounds between the plugin and web app. Keep backups before removing a track. The web app's browser library is separate.
- In Sequencer, select a step or arm Step Rec and play the editor keyboard. Follow host uses the reported tempo, play state and quarter-note position. The native processor handles gates, ties, tempo changes, seeks and loop boundaries. Without host timing the Play button uses the internal tempo. Enabled patterns keep running when the editor closes.
- Record motion using host automation. The web app retains Motion Rec, live key transpose, dedicated hardware MIDI and audio monitoring. The plugin has no physical MIDI output or SysEx transmission. File export opens a save dialog.

## Implementation

`apps/plugin` mounts the existing React App and injects a native engine into the shared Zustand store. The WebView loads bundled HTML, CSS, font, JavaScript and GLB through JUCE's local resource provider. No web service worker or AudioContext is started. The JUCE editor exchanges version 1 events from `packages/platform/protocol.ts`. The processor owns the session and publishes snapshots on request and restore. The UI sends parameter differences during edits and complete tones on preset or metadata changes. Performance settings and pattern data stay outside the patch.

`apps/plugin/generate.mjs` generates the C++ parameter mapping, default tone, key follow, envelope and vibrato tables from the TypeScript sources. Keep released IDs stable. In the registry each End precedes its Sustain. When independent host automation crosses the two, the effective sustain becomes −1. No generated headers are checked in.

`native/dsp/Synth.h` runs the 40 kHz chip model and reconstructs audio at the host rate. `native/juce` consumes host MIDI at sample offsets. A bounded editor queue, separate ownership bits for channels, editor and sequencer, and a three-slot settings exchange keep JSON, I/O and WebView calls outside audio processing. Closing the editor releases the editor's notes. Panic clears the instrument.

## Verification

```sh
npm run test:plugin
native/build/CZTests ui
auval -v aumu CzPd CzEd
```

The first command builds an independent test host and runs CTest. macOS audio services must be available for AU registration. The second opens a short-lived editor window and requires a graphical session and WebGL. The last checks the installed Audio Unit.

Local Apple silicon checks covered VST3 and AU bundle loading and rendering, Apple AU validation, the WKWebView editor, processor state round trips, two instances, note ownership and simulated transport. The reference suite compares all 19 factory tones at 44.1, 48 and 96 kHz with blocks of 63, 128 and 511 frames respectively. It compares one-second two-note renders against the TypeScript engine. These checks do not establish compatibility with every DAW or fidelity to physical hardware. Test full project reopen, offline bounce, automation writing and resizing in each target DAW before release.
