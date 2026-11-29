---
"@tonaljs/beat-map": minor
---

`BeatMap.quantize(positions, { divisions, beat, tolerance })`: played positions on a grid, with a division chosen per beat (the smallest of the candidates, `[1, 2, 3, 4]` by default, that puts every note of the beat within a fraction of a step, 0.2 by default, without two notes on one step). Each position gives `{ position, offset, division }`: the exact position, what was played beyond it, and the beat's division. Positions already on a candidate's grid stay where they are.
