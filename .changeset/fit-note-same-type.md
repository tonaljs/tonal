---
"@tonaljs/chord": patch
---

`Chord.fitNote` to a chord of the same type (the same chord, or the chord transposed) keeps every note's role, chord tone or not: `fitNote(n, c, c)` returns `n`, and a transposition goes back to the same notes. Before, notes that weren't chord tones snapped to a tension (`fitNote("F3", "C7", "C7")` gave `"F#3"`). Fitting to another type doesn't change.
