---
"@tonaljs/scale": patch
"tonal": patch
---

`Scale.detect` returns `[]` when the tonic is not a valid note. Before, it returned names without a tonic, like `" major"`, for the notes read from C.
