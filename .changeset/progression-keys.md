---
"@tonaljs/progression": minor
---

`Progression.keys(chords)`: the key of each chord of a progression, where it modulates and where it only borrows (a secondary dominant keeps its key), from documented scores (I7 and IV7 in the key, as in the blues), cadences and a cost for changing key. The chords can be symbols or chords in time (`Chart.chords(chart)`): then a chord weighs by its duration (a dominant never more than 1) and a chord after the first of its bar 3/4. `Progression.keyAreas(chords)`: the same reading as key areas, overlapping on pivot chords.
