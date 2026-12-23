---
"@tonaljs/note": patch
"tonal": patch
---

`Note.enharmonic` keeps the octave of a note that is already spelled as the given pitch class: `Note.enharmonic("Cb4", "Cb")` is `"Cb4"`. Before, it was `"Cb3"` (and `Note.enharmonic("B#3", "B#")` was `"B#2"`).
