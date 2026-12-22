---
"@tonaljs/note": patch
---

`Note.enharmonic` keeps the octave when the destination is the pitch class of the note itself: `Note.enharmonic("Cb4", "Cb")` is `"Cb4"`, not `"Cb3"`, and `Note.enharmonic("B#4", "B#")` is `"B#4"`, not `"B#3"`
