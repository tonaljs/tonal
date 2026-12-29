---
"@tonaljs/scale": patch
"tonal": patch
---

`Scale.rangeOf` returns `[]` when a note has no octave, as documented. Before, `Scale.rangeOf("C major")("C4", "E")` went down to octave -100.
