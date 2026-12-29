---
"@tonaljs/key": patch
"tonal": patch
---

`Key.analyzeChord`: a diminished chord before a chord on the raised 6th or 7th of a minor key has its target. `E#o7` before `F#m7b5` in A minor is `viio7/vi`. Before, the numeral was cut off, `viio7/`, and the target was empty.
