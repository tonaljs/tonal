# @tonaljs/mode

## 4.9.12

### Patch Changes

- Updated dependencies [1cef604]
  - @tonaljs/scale-type@4.11.0

## 4.9.11

### Patch Changes

- d2ce858: Declare every package side-effect free (`"sideEffects": false`), so bundlers can leave out the modules an app doesn't use: `import { Note } from "tonal"` bundles to about 8 KB instead of 44 KB.
- Updated dependencies [1c21022]
- Updated dependencies [d2ce858]
  - @tonaljs/interval@5.2.1
  - @tonaljs/collection@4.9.4
  - @tonaljs/pcset@4.10.9
  - @tonaljs/pitch-distance@5.1.4
  - @tonaljs/pitch-note@6.2.2
  - @tonaljs/scale-type@4.10.3

## 4.9.10

### Patch Changes

- Updated dependencies [1a13828]
  - @tonaljs/pitch-note@6.2.1
  - @tonaljs/pitch-distance@5.1.3
  - @tonaljs/collection@4.9.3
  - @tonaljs/pcset@4.10.8
  - @tonaljs/scale-type@4.10.2

## 4.9.9

### Patch Changes

- Updated dependencies [ce9b347]
  - @tonaljs/pitch-note@6.2.0
  - @tonaljs/pcset@4.10.7
  - @tonaljs/pitch-distance@5.1.2
  - @tonaljs/scale-type@4.10.1

## 4.9.8

### Patch Changes

- Updated dependencies [3456e6c]
  - @tonaljs/scale-type@4.10.0

## 4.9.7

### Patch Changes

- Updated dependencies [1cf932e]
  - @tonaljs/pcset@4.10.6
  - @tonaljs/scale-type@4.9.7

## 4.9.6

### Patch Changes

- Updated dependencies [f2cecb3]
- Updated dependencies [d81d784]
- Updated dependencies [66f551a]
- Updated dependencies [223f729]
- Updated dependencies [99ee8a1]
- Updated dependencies [f2cecb3]
  - @tonaljs/interval@5.2.0
  - @tonaljs/pitch-note@6.1.3
  - @tonaljs/pcset@4.10.5
  - @tonaljs/collection@4.9.2
  - @tonaljs/pitch-distance@5.1.1
  - @tonaljs/scale-type@4.9.6

## 4.9.5

### Patch Changes

- Updated dependencies [61dedc5]
- Updated dependencies [875f1b7]
- Updated dependencies [875f1b7]
  - @tonaljs/pitch-distance@5.1.0
  - @tonaljs/interval@5.1.2
  - @tonaljs/pcset@4.10.4
  - @tonaljs/scale-type@4.9.5

## 4.9.4

### Patch Changes

- 4694a12: - Build `dist/index.js` and `dist/index.d.ts` again, so the `main` and `types` entries of every package resolve. Since the tsdown migration the build wrote `index.cjs` and `index.d.cts` instead, and `require("tonal")` or `import "tonal"` in Node failed with "Cannot find module".
- Updated dependencies [4694a12]
  - @tonaljs/collection@4.9.1
  - @tonaljs/interval@5.1.1
  - @tonaljs/pcset@4.10.3
  - @tonaljs/pitch-distance@5.0.7
  - @tonaljs/pitch-note@6.1.2
  - @tonaljs/scale-type@4.9.4

## 4.9.3

### Patch Changes

- 9aeb912: - Add `maj11` chord type (major eleventh) (#476)
  - Name `aug7` chord type as "seventh augmented fifth", so `Chord.get("Caug7").type` is no longer empty (#500)
  - `Chord.steps` and `Chord.degrees` keep the tonic octave when the chord is given as tokens: `Chord.steps(["C4", "aug"])` (#497)
  - `TimeSignature.get` accepts common time (`C`) and cut time (`C|`, `¢`) symbols, and no longer throws on invalid input (#490)
  - `Interval.get` rejects malformed intervals like `ddd5` or `5Pgarbage` (#494)
  - Faster pitch class set normalization (#499)
  - Invalid input is no longer cached, so caches can't grow without limit (#498)
  - `Object.prototype` keys like `"constructor"` no longer return built-in functions from `Interval.get`, `RomanNumeral.get`, `ChordType.get`, `ScaleType.get` and `Mode.get`
- Updated dependencies [9aeb912]
  - @tonaljs/pitch-note@6.1.1
  - @tonaljs/pcset@4.10.2
  - @tonaljs/scale-type@4.9.3
  - @tonaljs/pitch-distance@5.0.6

## 4.9.2

### Patch Changes

- Updated dependencies
  - @tonaljs/scale-type@4.9.2

## 4.9.1

### Patch Changes

- Updated dependencies [b791283]
  - @tonaljs/pitch-note@6.1.0
  - @tonaljs/pcset@4.10.1
  - @tonaljs/pitch-distance@5.0.5
  - @tonaljs/scale-type@4.9.1

## 4.9.0

### Minor Changes

- b113754: #### `default` export is deprecated for @tonaljs modules

  Using default exports for single packages are deprecated, so instead of:

  ```js
  import Note from "@tonaljs/note";
  ```

  You should do this:

  ```js
  import * as Note from "@tonaljs/note";
  ```

  The same for all modules.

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

- Updated dependencies [b113754]
- Updated dependencies [4e05792]
- Updated dependencies [56d89f7]
  - @tonaljs/scale-type@4.9.0
  - @tonaljs/pcset@4.10.0
  - @tonaljs/pitch-distance@5.0.4
  - @tonaljs/collection@4.9.0
  - @tonaljs/interval@5.1.0

## 4.8.4

### Patch Changes

- Updated dependencies [48fecc4]
- Updated dependencies [48fecc4]
- Updated dependencies [48fecc4]
  - @tonaljs/interval@5.0.0
  - @tonaljs/core@5.0.0
  - @tonaljs/pcset@4.9.2
  - @tonaljs/scale-type@4.8.5

## 4.8.3

### Patch Changes

- Dependencies between packages are now fixed
- Updated dependencies
  - @tonaljs/scale-type@4.8.4
  - @tonaljs/interval@4.8.2
  - @tonaljs/pcset@4.9.1
  - @tonaljs/core@4.10.4

## 4.8.2

### Patch Changes

- Named type was renamed to NamedPitch. Add old export for backwards compatibility
- Updated dependencies
  - @tonaljs/collection@4.8.1
  - @tonaljs/core@4.10.3
  - @tonaljs/interval@4.8.1
  - @tonaljs/pcset@4.8.3
  - @tonaljs/scale-type@4.8.3

## 4.8.0

### Minor Changes

- - fix time signature parsing
  - add support for irrational time signatures
  - add option `assumePerfectFifth` to `Chord.detect` function

### Patch Changes

- Updated dependencies
  - @tonaljs/collection@4.8.0
  - @tonaljs/core@4.8.0
  - @tonaljs/interval@4.8.0
  - @tonaljs/pcset@4.8.0
  - @tonaljs/scale-type@4.8.0

## 4.7.2

### Patch Changes

- Unify package versions
- Updated dependencies
  - @tonaljs/core@4.7.2
  - @tonaljs/collection@4.7.2
  - @tonaljs/interval@4.7.2
  - @tonaljs/pcset@4.7.2
  - @tonaljs/scale-type@4.7.2

## 4.7.1

### Patch Changes

- fix npm publish problem
- Updated dependencies
  - @tonaljs/collection@4.7.1
  - @tonaljs/core@4.6.12
  - @tonaljs/interval@4.7.1
  - @tonaljs/pcset@4.7.1
  - @tonaljs/scale-type@4.7.1

## 4.7.0

### Minor Changes

- b120fc42: Publish tonal in `tonal` package. So use `npm install tonal` instead of `npm install @tonaljs/tonal`

### Patch Changes

- fix memory leak
- Updated dependencies
- Updated dependencies [b120fc42]
  - @tonaljs/collection@4.7.0
  - @tonaljs/core@4.6.11
  - @tonaljs/interval@4.7.0
  - @tonaljs/pcset@4.7.0
  - @tonaljs/scale-type@4.7.0

## 4.6.10

### Patch Changes

- Bug fixing
- Updated dependencies
  - @tonaljs/collection@4.6.10
  - @tonaljs/core@4.6.10
  - @tonaljs/interval@4.6.10
  - @tonaljs/pcset@4.6.10
  - @tonaljs/scale-type@4.6.10
