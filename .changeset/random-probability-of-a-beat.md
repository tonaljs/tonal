---
"@tonaljs/rhythm-pattern": minor
"tonal": minor
---

`RhythmPattern.random`: `probability` is now the probability of a beat, as in `RhythmPattern.probability`: 1 gives all beats and 0 gives all rests. Before it was the opposite; pass `1 - p` to keep the old density. `RhythmPattern.probability` gives a beat when `rnd()` is less than the probability (it was at most), so a probability of 0 is never a beat and both functions agree.
