# Offline touchscreen controller

Create apps/hardware when the first device adapter is available. Leave the computer, OS and transport implementation open. The application supplies only Hardware Mode in capabilities and omits the software factory, DAW services and browser permission workflow. Reject software-mode requests at the service boundary and hide the source switch.

Bundle shared React panels, design-system CSS, local fonts and model resources for offline use. Bind patch selectors, gestures, history and note ownership to a local store. Provide touch capture, multi-touch key release, cancellation and a fallback for unavailable 3D acceleration. Validate layout, drag precision, focus loss and sustained touches on the actual screen.

Route device MIDI through one paced output queue. Preserve final sends, Panic on route changes, no input echo and temporary buffer writes only. Supply an internal tempo provider and optionally an independently verified external clock. Keep synchronized modulation within measured device limits.

Use the same versioned bank and file codec. Implement atomic local writes, backup import/export, offline startup and recovery from interrupted writes. Test cold boot without networking, unplug during playback, stuck-note recovery, power loss, SysEx round trips and library restoration on real hardware.
