# @tonaljs/time

## 1.1.1

### Patch Changes

- Updated dependencies [65ce7d8]
  - @tonaljs/time-signature@4.10.5

## 1.1.0

### Minor Changes

- e63ed81: `Time.metricWeight(position, timeSignature)`: how strong a place in the bar is, 1 on the downbeat and half for each level below it, with the levels from the meter's pulses (in 4/4 the third beat is 1/2, the second and fourth 1/4; in 6/8 the second dotted quarter is 1/2; in 2+2+3/8 each group starts at 1/2). The beat strengths of music21, with triplets at the level of the eighths.

### Patch Changes

- e481ce3: Fixes from running the music-in-time packages over 230,000 MIDI files and scores:

  - `BeatMap.quantize`: a beat whose notes are all on the grid of a candidate takes the smallest such candidate, so positions already on a grid stay where they are (a note at 5/6 of a beat went to the next downbeat with `[1, 2, 3, 4, 6]`). The docs say to quantize each voice on its own: voices can need different divisions in one beat.
  - Grooves: a groove with two steps played at the same place (closer than 1e-9 of a beat) isn't valid, so `straighten` stays the exact inverse of `applyGroove`.
  - `Time.metricWeight` is 4.5 times faster (integer arithmetic, and time signatures read once).

## 1.0.1

### Patch Changes

- d2ce858: Declare every package side-effect free (`"sideEffects": false`), so bundlers can leave out the modules an app doesn't use: `import { Note } from "tonal"` bundles to about 8 KB instead of 44 KB.
- 0e796a2: Faster arithmetic on fractions: `add`, `sub`, `mul`, `div`, `compare`, `equal` and `toNumber` skip normalising inputs that are arrays of integers (1.2–1.6× faster each; sorting and slicing events about 2× faster). The results are the same as before.
- Updated dependencies [d2ce858]
  - @tonaljs/duration-value@4.9.3
  - @tonaljs/time-signature@4.10.4

## 1.0.0

### Major Changes

- 5acfe18: A new package, `@tonaljs/time` (`Time` in `tonal`): musical time as exact values. Positions and durations are numbers of quarter notes, returned as reduced fractions (`[3, 2]` is a dotted quarter, `[1, 3]` a triplet eighth), so triplets and septuplets add up exactly. As input, functions also take exact numbers (multiples of 1/1024, like `1.5`) and strings (`"3/2"`).

  - `fraction`, `add`, `sub`, `mul`, `div`, `compare`, `equal`, `toNumber`, `toString`.
  - `duration("q.")` is `[3, 2]`: a `DurationValue` in quarters.
  - `meter("6/8")` gives the length of the bar (`[3, 1]`), of the beat (the lower note: `[1, 2]`) and of each pulse (the groups it's felt in: two dotted quarters); additive meters have one pulse per group.
  - `fromBarBeat("2:3+1/3", "4/4")` is `[19, 3]`, and `toBarBeat` goes back. Beats are the lower note, as in most music software: in 6/8 the second dotted quarter is `"1:4"`.
  - `onsets(pattern, step, start)` turns a `RhythmPattern` into positions: `onsets([1, 0, 0, 1, 0, 0, 1, 0], [1, 2])` is `[[0, 1], [3, 2], [3, 1]]`.

  It says where something is in musical time, never when it plays: no seconds, tempo or scheduling.
