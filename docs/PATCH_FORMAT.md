# Patch compatibility

Patch in packages/cz-core/model.ts describes two lines, DCO waves, DCW and DCA key follow, pitch, filter and amplitude envelopes, line selection, modulation, detune, octave and vibrato. Every envelope has eight rates and levels. Indices start at zero, s = -1 means no sustain and e marks the last stage. Analog controls are derived views. Switching representation leaves data intact.

Tone adds id, name, category, favorite and optional original base bytes. Keep an independent copy of imported bytes and pass it into encode on every edit. The encoder retains untouched quantization and unknown fields. A hardware payload has exactly 128 bytes. File frames carry low then high nibbles. The hardware transmit copy adjusts recognized vibrato words in czFrame and only addresses temporary buffer 0x60. The existing channel-one current-sound exchange is the only direct read.

Bank schemaVersion 1 stores patches with metadata and bytes as JSON integer arrays. The browser stores user tones and factoryFavorites at cz-editor.library. Factory data ships locally. readBank accepts existing legacy arrays, including validated editor models. Browser migration reads earlier CZ keys and the cz101 IndexedDB library without deleting the originals. Preserve collision handling, stale-write detection and session-only recovery on failure. Reject unknown versions. Introduce future migrations at readBank with independent fixtures.

The active unsaved tone and history remain in memory. Saving a user patch and exporting a backup keep their existing semantics. The future Session schema in platform/protocol.ts keeps the active editor model and optional original byte array together for unsaved DAW recall. Keep modulation, performance settings and automation separate from hardware bytes. Validate message data before accepting it.

tests/v6.json contains five original golden frames. The other factory tones have their original packed bytes in packages/presets/factory-patches.json. Never regenerate either oracle from a changed encoder.
