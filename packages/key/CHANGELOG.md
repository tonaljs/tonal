# @tonaljs/key

## 4.15.2

### Patch Changes

- 5d31c6b: `Key.analyzeChord`: a diminished chord before a chord on the raised 6th or 7th of a minor key has its target. `E#o7` before `F#m7b5` in A minor is `viio7/vi`. Before, the numeral was cut off, `viio7/`, and the target was empty.
- 8f31565: `Key.analyzeChord`: the numeral of a minor chord written with `mi` is right. `Dmi7` in C major is `ii7`; before, it was `iii7`.
- Updated dependencies [7cde729]
  - @tonaljs/chord@6.9.2
  - @tonaljs/progression@4.12.3
  - @tonaljs/time@1.1.1

## 4.15.1

### Patch Changes

- Updated dependencies [b485a00]
  - @tonaljs/note@4.14.3
  - @tonaljs/chord@6.9.1
  - @tonaljs/progression@4.12.2

## 4.15.0

### Minor Changes

- b460282: `Key.detect(notes, { profile })`: find the key of some notes (names, MIDI numbers, or events weighted by their `duration`) with the Krumhansl–Schmuckler algorithm. The 24 major and minor keys, best first, `{ name, tonic, type, score }`, with five profiles (`"temperley"`, the default, `"krumhansl"`, `"aarden"`, `"bellman"`, `"simple"`) or your own. The scores are music21's with the same profiles; on whole pieces it finds the annotated key of 90% of 191 classical scores and 82% of 909 pop songs.

### Patch Changes

- Updated dependencies [57d6bc6]
- Updated dependencies [e481ce3]
- Updated dependencies [1cef604]
- Updated dependencies [e63ed81]
  - @tonaljs/chord@6.9.0
  - @tonaljs/time@1.1.0
  - @tonaljs/scale-type@4.11.0
  - @tonaljs/progression@4.12.1
  - @tonaljs/note@4.14.2

## 4.14.1

### Patch Changes

- d2ce858: Declare every package side-effect free (`"sideEffects": false`), so bundlers can leave out the modules an app doesn't use: `import { Note } from "tonal"` bundles to about 8 KB instead of 44 KB.
- Updated dependencies [c0d0604]
- Updated dependencies [1c21022]
- Updated dependencies [cefcae9]
- Updated dependencies [609b89a]
- Updated dependencies [d2ce858]
  - @tonaljs/chord@6.8.1
  - @tonaljs/pitch-interval@6.4.2
  - @tonaljs/progression@4.12.0
  - @tonaljs/note@4.14.1
  - @tonaljs/pitch-distance@5.1.4
  - @tonaljs/pitch-note@6.2.2
  - @tonaljs/roman-numeral@4.10.4
  - @tonaljs/scale-type@4.10.3

## 4.14.0

### Minor Changes

- 9b2fe65: `Key.pivotChords(from, to, { sevenths, chromatic })`: the chords two keys share (pivot chords for a modulation), with the numeral of each in both keys. Triads by default, 7th chords with `sevenths`; a minor key has the chords of its three forms. With `chromatic`, also the chords with a functional reading in the other key (D: V/V in C, V in G).

## 4.13.0

### Minor Changes

- bda437e: `Key.analyzeChord(key, chord, { previous, next })`: what a chord does in a key, every reading ranked (diatonic, secondary dominant, tritone substitute, related ii, borrowed, backdoor, passing and common-tone diminished, chromatic), with the numeral as the books write it (`V7/ii`, `subV7/I`), its function, the scale it comes from and a chord scale chosen by function (#187).
- 917988c: `Key.borrowedChords(key)`: the chords a key borrows from its parallel scales (modal interchange), each with its numeral, the scale it comes from and the numerals it replaces. `Key.substitutes(key, chord, { next, kinds })`: `Chord.substitutes` in a key, plus the key's chords with the same function and the borrowed chords that replace it.

  The key's substitute dominants are now `Chord.tritoneSubstitute` of its secondary dominants, spelled with fewer accidentals as a lead sheet writes them: `B7`, not `Cb7`, for `F7` (in `substituteDominants`, their supertonics and `Key.majorKeyChords` / `minorKeyChords`). Only the roots that were Cb or Fb change.

### Patch Changes

- Updated dependencies [2b416cc]
- Updated dependencies [7143250]
  - @tonaljs/chord@6.8.0
  - @tonaljs/progression@4.11.9

## 4.12.4

### Patch Changes

- Updated dependencies [8b44eee]
  - @tonaljs/note@4.14.0

## 4.12.3

### Patch Changes

- Updated dependencies [659c1a5]
- Updated dependencies [7ce587b]
  - @tonaljs/note@4.13.0

## 4.12.2

### Patch Changes

- Updated dependencies [1a13828]
  - @tonaljs/pitch-note@6.2.1
  - @tonaljs/note@4.12.9
  - @tonaljs/roman-numeral@4.10.3

## 4.12.1

### Patch Changes

- Updated dependencies [ce9b347]
  - @tonaljs/pitch-note@6.2.0
  - @tonaljs/note@4.12.8
  - @tonaljs/roman-numeral@4.10.2

## 4.12.0

### Minor Changes

- bf12819: Key: substitute dominants never have a double flat, and the harmonic minor IV chord scale is "dorian #4".

  - **Substitute dominants** are spelled a diminished fifth above their secondary dominant, as before, unless that needs a double flat or sharp: then they take the simplest name, as a lead sheet writes them. In Eb major the substitute of `Eb7` is `A7`, not `Bbb7`, and its ii is `Em7`, not `Fbm7`:

    ```js
    Key.majorKey("Eb").substituteDominants; // => ["", "Gb7", "Ab7", "A7", "Cb7", "Db7", ""]
    Key.minorKey("C").natural.substituteDominants; // => ["Db7", "", "", "Gb7", "Ab7", "A7", "Cb7"]
    ```

    Roots with a single flat keep their spelling (`Cb7` in Gb major, where Cb is a note of the key). Since `minorKeyChords` merges chords by name, `A7` in C minor now has two roles: `subV/bVI` and `V/II`.

  - **The fourth degree of harmonic minor** had "lydian diminished", a scale with a note outside the key (F lydian diminished has E, C harmonic minor has Eb). It is now "dorian #4" (F G Ab B C D Eb), which fits the degree's chord, Fm7.

## 4.11.8

### Patch Changes

- @tonaljs/note@4.12.7

## 4.11.7

### Patch Changes

- Updated dependencies [6c10671]
  - @tonaljs/roman-numeral@4.10.1
  - @tonaljs/note@4.12.6

## 4.11.6

### Patch Changes

- 8a32ef0: `Key` supertonics have the right chord quality (#232).

  - `secondaryDominantSupertonics`: a ii-V into a minor chord gets a half-diminished ii (`Em7b5` before `A7` → `Dm`), and a ii-V into a major chord gets a minor seventh ii (`Gm7` before `C7` → `F`). They were swapped since `@tonaljs/key` 4.11.0 (#447). C major gives `["", "Em7b5", "F#m7b5", "Gm7", "Am7", "Bm7b5", ""]` (it was `["", "Em7", "F#m7", "Gm7b5", "Am7b5", "Bm7", ""]`).
  - `substituteDominantSupertonics`: the ii of a substitute dominant is always a minor seventh (`Bbm7` before `Eb7` → `Dm`), because a substitute dominant doesn't resolve to its own tonic. C major gives `["", "Bbm7", "Cm7", "Dbm7", "Ebm7", "Fm7", ""]` (it was `["", "Bbm7", "Cm7", "Dbm7b5", "Ebm7b5", "Fm7", ""]`).

  This also changes the deprecated `secondaryDominantsMinorRelative` and `substituteDominantsMinorRelative`, and the `ii/` and `subii/` roles of `majorKeyChords` and `minorKeyChords`. For example, in C major `Em7` is no longer `ii/II` (`Em7b5` is), and `Am7` is now also `ii/V`.

  The `@deprecated` tags of the `...MinorRelative` fields name the right replacement and show up in editors.

- Updated dependencies [66f551a]
- Updated dependencies [0ad56fe]
- Updated dependencies [6c44917]
  - @tonaljs/pitch-note@6.1.3
  - @tonaljs/roman-numeral@4.10.0
  - @tonaljs/note@4.12.5

## 4.11.5

### Patch Changes

- 012c2f2: Fix `majorTonicFromKeySignature`: only strings made of all `b` or all `#` are read as a key signature (`"F#"` and `"b#"` now give `null`), and `""` gives `"C"` (see #517)
- Updated dependencies [f3b53a4]
  - @tonaljs/note@4.12.4
  - @tonaljs/roman-numeral@4.9.4

## 4.11.4

### Patch Changes

- 4694a12: - Build `dist/index.js` and `dist/index.d.ts` again, so the `main` and `types` entries of every package resolve. Since the tsdown migration the build wrote `index.cjs` and `index.d.cts` instead, and `require("tonal")` or `import "tonal"` in Node failed with "Cannot find module".
- Updated dependencies [4694a12]
  - @tonaljs/note@4.12.3
  - @tonaljs/pitch-note@6.1.2
  - @tonaljs/roman-numeral@4.9.3

## 4.11.3

### Patch Changes

- Updated dependencies [9aeb912]
  - @tonaljs/pitch-note@6.1.1
  - @tonaljs/roman-numeral@4.9.2
  - @tonaljs/note@4.12.2

## 4.11.2

### Patch Changes

- @tonaljs/note@4.12.1

## 4.11.1

### Patch Changes

- Updated dependencies [b791283]
  - @tonaljs/pitch-note@6.1.0
  - @tonaljs/note@4.12.0
  - @tonaljs/roman-numeral@4.9.1

## 4.11.0

- New `Key.majorKeyChords` and `Key.minorKeyChords` functions.

```js
import * as Key from "tonal";

Key.majorKeyChords("C").find((chord) => chord.name === "Em"); // => { name: "Em", roles: ["T", "ii/II"] }
```

- Renamed fields of key results. `secondaryDominantsMinorRelative` is now `secondaryDominantSupertonics` and `substituteDominantsMinorRelative` is now `substituteDominantSupertonics`. Previous names are kept for compatibility as deprecated (will be removed in next major version)

## 4.10.0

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

### Patch Changes

- Updated dependencies [b113754]
- Updated dependencies [3cd5f16]
  - @tonaljs/roman-numeral@4.9.0
  - @tonaljs/note@4.11.0

## 4.9.4

### Patch Changes

- Updated dependencies [48fecc4]
- Updated dependencies [48fecc4]
  - @tonaljs/core@5.0.0
  - @tonaljs/note@4.10.3
  - @tonaljs/roman-numeral@4.8.3

## 4.9.3

### Patch Changes

- Dependencies between packages are now fixed
- Updated dependencies
  - @tonaljs/roman-numeral@4.8.2
  - @tonaljs/core@4.10.4
  - @tonaljs/note@4.10.2

## 4.9.2

### Patch Changes

- Named type was renamed to NamedPitch. Add old export for backwards compatibility
- Updated dependencies
  - @tonaljs/core@4.10.3
  - @tonaljs/note@4.10.1
  - @tonaljs/roman-numeral@4.8.1

## 4.9.1

### Patch Changes

- Fix test

## 4.9.0

### Minor Changes

- 10056eff: Add triads to key.

  For example: `Key.majorKey("C").triads` or `Key.minorKey("C").melodic.triads`

## 4.8.0

### Minor Changes

- - fix time signature parsing
  - add support for irrational time signatures
  - add option `assumePerfectFifth` to `Chord.detect` function

### Patch Changes

- Updated dependencies
  - @tonaljs/core@4.8.0
  - @tonaljs/note@4.8.0
  - @tonaljs/roman-numeral@4.8.0

## 4.7.2

### Patch Changes

- Unify package versions
- Updated dependencies
  - @tonaljs/core@4.7.2
  - @tonaljs/note@4.7.2
  - @tonaljs/roman-numeral@4.7.2

## 4.7.1

### Patch Changes

- fix npm publish problem
- Updated dependencies
  - @tonaljs/core@4.6.12
  - @tonaljs/note@4.7.1
  - @tonaljs/roman-numeral@4.7.1

## 4.7.0

### Minor Changes

- b120fc42: Publish tonal in `tonal` package. So use `npm install tonal` instead of `npm install @tonaljs/tonal`

### Patch Changes

- fix memory leak
- Updated dependencies
- Updated dependencies [b120fc42]
  - @tonaljs/core@4.6.11
  - @tonaljs/note@4.7.0
  - @tonaljs/roman-numeral@4.7.0

## 4.6.10

### Patch Changes

- Bug fixing
- Updated dependencies
  - @tonaljs/core@4.6.10
  - @tonaljs/note@4.6.10
  - @tonaljs/roman-numeral@4.6.10
