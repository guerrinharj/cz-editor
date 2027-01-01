# CZ Editor workspaces

The original application used one Vite root, React 19, Zustand, TypeScript, Three.js and two AudioWorklets. Patch editing, library access, MIDI and synthesis shared a source tree. The existing codec already separated patch bytes from wire messages, and the DSP already ran without a browser. The migration keeps those boundaries and uses npm workspaces with source exports. Vite, esbuild and Vitest resolve the same TypeScript modules. No separate package build or remote service is required.

| Path | Responsibility |
| --- | --- |
| apps/web | HTML, public GLB and license, lifecycle, permission prompts, Zustand composition, history, input capture, Web MIDI, DIN scheduling, worklets and offline registration |
| apps/plugin | Local React entry, host bindings, message validation and native table generation |
| native | JUCE editor, processor, C++ synthesis, CMake targets and native tests |
| packages/cz-core | Canonical model, validation, Analog and pitch transformations, scope and waveform geometry |
| packages/sysex | File codec, current sound request and reply, temporary hardware frames |
| packages/presets | Factory JSON, Tone metadata, bank validation, legacy imports, backups and merging |
| packages/synthesis | Phase Distortion reference DSP, stage and oscillator math, note ownership and monitor gap processing |
| packages/ui | React editor bindings, controls, LCD, envelopes, synthesis panels, waves, key mapping and Three.js renderer |
| packages/design-system | Instrument CSS module, shared selectors, materials, tokens and local Michroma font |
| packages/platform | Service contracts and versioned frontend/native messages |
| packages/tempo-sync | Musical duration, position and transport math |
| tests, tools | Compatibility fixtures, unit and browser tests, production smoke and offline audio comparison |

Shared modules never import an application. React surfaces may use DOM rendering. The Stage renderer accepts a local model URL, state and a gesture binder. The browser wrapper handles input lifecycle, lazy loading and fallback keys. The web shell still owns device settings, library workflows, keyboard routing, motion capture and timer-driven sequencing. The plugin mounts the same App with a host adapter. It uses the step editor without starting the browser sequencer. Native processing consumes host time and MIDI directly.

## Development

Use Node 22.13+ on the 22 line or Node 24. Run from the repository root.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm run test:shared
npm test
npm run e2e
npm run build
node tests/smoke.mjs
npm run audio
```

Install Chromium with `npx playwright install chromium` if needed. Playwright owns test-results and clears it on startup. Archive comparisons before another run. The shared suite runs without the web store. The smaller `npm run test:local` fallback uses esbuild. The audio harness executes the built processor with simulated blocks. See [AUDIO.md](../AUDIO.md) for calibration limits.

## Deployment

Keep the Vercel project at repository root. The existing vercel.json runs npm run build, delegates to @cz/web, emits root dist and keeps the no-cache header for /sw.js. The web tsconfig follows only the web entry tree and its imports. Root offline.mjs hashes the entry and GLB and precaches local assets, including worklets. Preserve the same HTTPS origin, routes, environment and public URLs so browser data and permission scopes stay intact. The browser may still require renewed consent. No native targets participate in this build.

## Further work

See [platform services](PLATFORM_ADAPTERS.md), [patch compatibility](PATCH_FORMAT.md), [timing](TEMPO_SYNC.md), [JUCE](VST3_ROADMAP.md) and [touchscreen](HARDWARE_ROADMAP.md). See the JUCE guide for native build and verification commands. Keep native toolchains in separate build jobs.
