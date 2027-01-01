# Platform adapters

Use packages/platform/services.ts as the boundary and apps/web/src/platform.ts as the browser composition example. Supply a platform per application. The generic input, access and file handles stay local to the implementation. Provide EditorBindings through the @cz/ui/Editor context, import @cz/design-system/panel.css and use the instrument CSS module on the outer container. Bind selector hooks to a stable state source, group pointer gestures with begin and finish and pass edits through edit and turn.

| Service | Web | Plugin target | Touchscreen target |
| --- | --- | --- | --- |
| MIDI | Web MIDI access with SysEx permission | Host input | Device ports |
| Audio | VirtualCZEngine and AudioWorklet | Native processor | Omit software engine |
| Persistence | Local library, migration and preferences | Project snapshot with per-instance library | Local files |
| Files | Browser File and Blob downloads | WebView file picker and native save dialog | Local picker |
| Clock | Internal sequencer BPM | Host transport or standalone internal | Internal or external |
| Modes | Virtual and Hardware | Software | Hardware only |

Capabilities describe available routes. Browser API presence does not imply permission. Subscribe to connection changes, detach previous callbacks and release notes before a route or source change. Virtual detaches physical output. Incoming notes must never echo to the CZ. Preserve ownership by source and the existing Panic and asynchronous disposal behavior.

CzSysEx prepares the current-sound request, parses the reply and builds a temporary frame. The transport serializes all bytes via one monotonic DIN timeline per output. Keep the replaceable pending frame, final flush, vibrato gating and guard times. File export uses the separate file codec. Never expose an arbitrary memory write through a bridge.

The web shell retains media capture, device preferences, page lifecycle and storage migration. Audio input monitoring is independent of software synthesis. Update running worklets via MessagePort. The plugin adapter implements SynthEngine with queued note commands and receives meter snapshots separately. HostTransport subscriptions are for the display. Real-time processing reads native transport directly.
