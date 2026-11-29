# @tonaljs/interval

## 5.2.1

### Patch Changes

- 1c21022: Intervals with the quality first accept the sign before the quality too: `Interval.get("-m3")` is `-3m`, like `"m-3"` and `"-3m"`.
- d2ce858: Declare every package side-effect free (`"sideEffects": false`), so bundlers can leave out the modules an app doesn't use: `import { Note } from "tonal"` bundles to about 8 KB instead of 44 KB.
- Updated dependencies [1c21022]
- Updated dependencies [d2ce858]
  - @tonaljs/pitch-interval@6.4.2
  - @tonaljs/pitch@5.0.5
  - @tonaljs/pitch-distance@5.1.4

## 5.2.0

### Minor Changes

- f2cecb3: Add `Interval.pitchClass`, `Interval.negate`, `Interval.abs` and `Interval.multiply`. `pitchClass` drops octaves and direction, like the distance between pitch classes (`pitchClass("-3M")` is `"6m"`), `negate` turns the direction around (`negate("3M")` is `"-3M"`), `abs` gives the ascending interval (`abs("-3M")` is `"3M"`), and `multiply` stacks an interval a number of times (`multiply("5P", 3)` is `"13M"`)
- d81d784: Interval consonance: `Interval.consonance` and `Interval.isConsonant`.

  `Interval.consonance` classifies an interval as `"perfect"` (unison, fifth and octave), `"imperfect"` (major and minor thirds and sixths) or `"dissonant"` (seconds, sevenths, the perfect fourth, and every augmented or diminished interval), and gives `""` for an invalid interval. Direction and octaves don't change it (`Interval.consonance("-12P")` is `"perfect"`), and the spelling decides, not the sound: `Interval.consonance("4d")` is `"dissonant"`. The perfect fourth is a dissonance unless you pass `{ consonantFourth: true }`.

  `Interval.isConsonant("6M")` is `true`: the interval is a perfect or imperfect consonance.

- f2cecb3: **Behaviour change.** `Interval.simplify` keeps the octave, however many octaves an interval spans, and `Interval.invert` gives the interval that completes the simplified interval to an octave. Before, `simplify` kept `8P` but turned `15P` into `1P`, and `invert` kept compound intervals compound and left unisons and octaves as they were. The new results follow music21's semi-simple intervals and complements:

  |                    | before  | now     |
  | ------------------ | ------- | ------- |
  | `simplify("15P")`  | `"1P"`  | `"8P"`  |
  | `simplify("-22P")` | `"-1P"` | `"-8P"` |
  | `invert("1P")`     | `"1P"`  | `"8P"`  |
  | `invert("8P")`     | `"8P"`  | `"1P"`  |
  | `invert("1A")`     | `"1d"`  | `"8d"`  |
  | `invert("9M")`     | `"14m"` | `"7m"`  |

  Other simple intervals are unchanged, and the direction is kept (`invert("-3M")` is still `"-6m"`). `Interval.get(i).simple` follows `simplify`: it's `8` for `"15P"`

### Patch Changes

- Updated dependencies [f2cecb3]
- Updated dependencies [e6cd704]
- Updated dependencies [f2cecb3]
  - @tonaljs/pitch-interval@6.3.0
  - @tonaljs/pitch-distance@5.1.1

## 5.1.2

### Patch Changes

- 875f1b7: Fix `Interval.add`, `Interval.subtract` and `Interval.transposeFifths` results that led to the wrong note. The letter steps now decide the direction of the result, even when the sound goes the other way: `subtract("2d", "1A")` is `2dd` (was `-7AA`) and `subtract("2m", "1AA")` is `2dd` (was `-7AA`). A unison still takes its direction from the sound: `subtract("1P", "1A")` is `-1A`.

  **Deprecated:** the `forceDescending` parameter of `coordToInterval`, since the letter steps already give the direction.

- Updated dependencies [61dedc5]
- Updated dependencies [875f1b7]
- Updated dependencies [875f1b7]
  - @tonaljs/pitch-distance@5.1.0
  - @tonaljs/pitch-interval@6.2.0

## 5.1.1

### Patch Changes

- 4694a12: - Build `dist/index.js` and `dist/index.d.ts` again, so the `main` and `types` entries of every package resolve. Since the tsdown migration the build wrote `index.cjs` and `index.d.cts` instead, and `require("tonal")` or `import "tonal"` in Node failed with "Cannot find module".
- Updated dependencies [4694a12]
  - @tonaljs/pitch@5.0.3
  - @tonaljs/pitch-distance@5.0.7
  - @tonaljs/pitch-interval@6.1.2

## 5.1.0

### Minor Changes

- 56d89f7: #### `default` export is deprecated for @tonaljs modules

  Using default exports for single packages are deprecated, so instead of:

  ```js
  import Note from "@tonaljs/note";
  ```

  You should do this:

  ```js
  import * as Note from "@tonaljs/note";
  ```

  The same for all modules.

### Patch Changes

- Updated dependencies [4e05792]
  - @tonaljs/pitch-distance@5.0.4

## 5.0.0

### Major Changes

- 48fecc4: Fix typo (breaking change): `substract` is now `subtract`

### Patch Changes

- Updated dependencies [48fecc4]
- Updated dependencies [48fecc4]
  - @tonaljs/pitch-interval@6.0.0
  - @tonaljs/pitch@5.0.2
  - @tonaljs/pitch-distance@5.0.3

## 4.8.2

### Patch Changes

- Dependencies between packages are now fixed
- Updated dependencies
  - @tonaljs/core@4.10.4

## 4.8.1

### Patch Changes

- Named type was renamed to NamedPitch. Add old export for backwards compatibility
- Updated dependencies
  - @tonaljs/core@4.10.3

## 4.8.0

### Minor Changes

- - fix time signature parsing
  - add support for irrational time signatures
  - add option `assumePerfectFifth` to `Chord.detect` function

### Patch Changes

- Updated dependencies
  - @tonaljs/core@4.8.0

## 4.7.2

### Patch Changes

- Unify package versions
- Updated dependencies
  - @tonaljs/core@4.7.2

## 4.7.1

### Patch Changes

- fix npm publish problem
- Updated dependencies
  - @tonaljs/core@4.6.12

## 4.7.0

### Minor Changes

- b120fc42: Publish tonal in `tonal` package. So use `npm install tonal` instead of `npm install @tonaljs/tonal`

### Patch Changes

- fix memory leak
- Updated dependencies
  - @tonaljs/core@4.6.11

## 4.6.10

### Patch Changes

- Bug fixing
- Updated dependencies
  - @tonaljs/core@4.6.10
