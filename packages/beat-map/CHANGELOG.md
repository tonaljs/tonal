# @tonaljs/beat-map

## 0.1.1

### Patch Changes

- 9987a6d: Keep beat zero at zero seconds when a beat map includes tempo changes before the origin.
  - @tonaljs/time@1.1.1

## 0.1.0

### Minor Changes

- 55ed4f4: Groove templates, `{ division, beat, offsets, velocities? }`: how each step of a beat is played, an offset in quarter notes (and a velocity factor) per step, in proportion between steps.

  - `swing(ratio, { beat })`: the groove of a swing ratio (2 is a triplet swing).
  - `grooveFrom(quantized, { division, beat, velocities })`: the groove of a performance, the median offset of each step from what `quantize` gives.
  - `applyGroove(groove, position)`: where a written position is played; `straighten(groove, played)`, its inverse, before quantizing.
  - `velocityAt(groove, position)`: the velocity factor of a position.

- 55ed4f4: New package `@tonaljs/beat-map`: from musical time to seconds and back. A beat map is a sorted list of `{ position, time }` (quarter notes, seconds), at a constant rate between entries:

  - `fromTempos`: a beat map from tempo changes (`{ position, qpm }`, quarter notes per minute); position 0 is at 0 seconds.
  - `fromBeats`: a beat map from the times of beats (a beat tracker, tapped beats), with the beat's length and the first beat's position.
  - `toSeconds` and `toPosition`: a position to its time and back; `toPosition` returns a number, since what's played isn't on a grid.
  - `tempos`: the tempo from each entry to the next.

  Experimental: it starts at 0.x and isn't part of `tonal` yet, so a minor version can change its API. Install it on its own.

- 55ed4f4: `BeatMap.quantize(positions, { divisions, beat, tolerance })`: played positions on a grid, with a division chosen per beat (the smallest of the candidates, `[1, 2, 3, 4]` by default, that puts every note of the beat within a fraction of a step, 0.2 by default, without two notes on one step). Each position gives `{ position, offset, division }`: the exact position, what was played beyond it, and the beat's division. Positions already on a candidate's grid stay where they are.

### Patch Changes

- e481ce3: Fixes from running the music-in-time packages over 230,000 MIDI files and scores:

  - `BeatMap.quantize`: a beat whose notes are all on the grid of a candidate takes the smallest such candidate, so positions already on a grid stay where they are (a note at 5/6 of a beat went to the next downbeat with `[1, 2, 3, 4, 6]`). The docs say to quantize each voice on its own: voices can need different divisions in one beat.
  - Grooves: a groove with two steps played at the same place (closer than 1e-9 of a beat) isn't valid, so `straighten` stays the exact inverse of `applyGroove`.
  - `Time.metricWeight` is 4.5 times faster (integer arithmetic, and time signatures read once).

- Updated dependencies [e481ce3]
- Updated dependencies [e63ed81]
  - @tonaljs/time@1.1.0
