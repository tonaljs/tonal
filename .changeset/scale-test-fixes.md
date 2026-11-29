---
"@tonaljs/beat-map": patch
"@tonaljs/time": patch
---

Fixes from running the music-in-time packages over 230,000 MIDI files and scores:

- `BeatMap.quantize`: a beat whose notes are all on the grid of a candidate takes the smallest such candidate, so positions already on a grid stay where they are (a note at 5/6 of a beat went to the next downbeat with `[1, 2, 3, 4, 6]`). The docs say to quantize each voice on its own: voices can need different divisions in one beat.
- Grooves: a groove with two steps played at the same place (closer than 1e-9 of a beat) isn't valid, so `straighten` stays the exact inverse of `applyGroove`.
- `Time.metricWeight` is 4.5 times faster (integer arithmetic, and time signatures read once).
