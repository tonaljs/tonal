# @tonaljs/voicing

## 5.4.8

### Patch Changes

- Updated dependencies [7cde729]
  - @tonaljs/chord@6.9.2
  - @tonaljs/voicing-dictionary@5.1.20

## 5.4.7

### Patch Changes

- Updated dependencies [b485a00]
  - @tonaljs/note@4.14.3
  - @tonaljs/chord@6.9.1
  - @tonaljs/voice-leading@5.2.7
  - @tonaljs/voicing-dictionary@5.1.19

## 5.4.6

### Patch Changes

- Updated dependencies [57d6bc6]
- Updated dependencies [1cef604]
  - @tonaljs/chord@6.9.0
  - @tonaljs/voicing-dictionary@5.1.18
  - @tonaljs/note@4.14.2
  - @tonaljs/range@4.9.12
  - @tonaljs/voice-leading@5.2.6

## 5.4.5

### Patch Changes

- 4518f69: `Voicing.get` and `Voicing.search` keep the spelling of the slash bass and of the `top` note: `G7/Bb` has a `Bb` bass (it was `A#`, the #9), and `{ top: "C5" }` on `A6` gives `C5` (it was `B#4`)
- 87a35d3: `Voicing.get` and `Voicing.search` find a voicing when the `top` note is the bass of a slash chord: `Voicing.get("C/E", { top: "E4" })` is `["E3", "G3", "C4", "E4"]` (it was `[]`). The top note is a voice of its own, above the bass: without `voices` it adds one, so no chord tone is left out, and with `voices` the least important tone makes room for it.

## 5.4.4

### Patch Changes

- d2ce858: Declare every package side-effect free (`"sideEffects": false`), so bundlers can leave out the modules an app doesn't use: `import { Note } from "tonal"` bundles to about 8 KB instead of 44 KB.
- b026e8f: `extensions: "available"` no longer adds the 13 to a 6 chord (it's the 6): with `bass: "root"`, a sixth chord over its 3rd or 5th on some roots (G6/D, F6/A, F6/C) gave no voicing.
- Updated dependencies [c0d0604]
- Updated dependencies [1c21022]
- Updated dependencies [d2ce858]
  - @tonaljs/chord@6.8.1
  - @tonaljs/interval@5.2.1
  - @tonaljs/note@4.14.1
  - @tonaljs/range@4.9.11
  - @tonaljs/voice-leading@5.2.5
  - @tonaljs/voicing-dictionary@5.1.17

## 5.4.3

### Patch Changes

- 0344655: `Voicing.get`, `search` and `sequence` with `bass: "root"` voice slash chords: the bass part plays the slash bass and the low interval limits count from it, so `Voicing.get("C/E", { bass: "root" })` is `["E2", "G3", "C4"]` instead of `[]`. The docs explain the options to voice a chart (`{ voices: 4, extensions: "available", bass: "root" }`).

## 5.4.2

### Patch Changes

- Updated dependencies [2b416cc]
- Updated dependencies [7143250]
  - @tonaljs/chord@6.8.0
  - @tonaljs/voicing-dictionary@5.1.16

## 5.4.1

### Patch Changes

- Updated dependencies [dcafad8]
- Updated dependencies [8b44eee]
  - @tonaljs/chord@6.7.0
  - @tonaljs/note@4.14.0
  - @tonaljs/voicing-dictionary@5.1.15
  - @tonaljs/voice-leading@5.2.4

## 5.4.0

### Minor Changes

- 7ce587b: Play note patterns over voicings and keep them in a register.

  - `Voicing.steps(voicing)` gives a function from a position to a note, 0 being the lowest voice, like `Scale.steps` and `Chord.steps`: `[0, 1, 2, 3].map(Voicing.steps(["C4", "E4", "G4"]))` is `["C4", "E4", "G4", "C5"]`. Past the top voice the voicing repeats above itself, moved up the fewest octaves that put its lowest note at or above the top note (two for C3 G3 E4), so `Pattern` arpeggios keep going up. Negative positions go down the same way.
  - `Note.fold(notes, [low, high])` moves a figure by octaves into a range, keeping its shape and spelling; with `{ each: true }` each note moves on its own. `Note.fold(["C2", "E2", "G2", "Bb2"], ["E2", "G3"])` is `["C3", "E3", "G3", "Bb3"]`.
  - `Chord.bass(chord, octave?)` is the slash bass, or the root: `Chord.bass("C7/E", 2)` is `"E2"`, `Chord.bass("C7")` is `"C"`.

  The pattern README plays patterns over voicings with `Voicing.steps`. The chord README shows approach notes for bass lines (a half step or a scale step below or above, the fifth, enclosures) as transpositions of the target.

### Patch Changes

- Updated dependencies [659c1a5]
- Updated dependencies [7ce587b]
  - @tonaljs/note@4.13.0
  - @tonaljs/chord@6.6.0
  - @tonaljs/voice-leading@5.2.3
  - @tonaljs/voicing-dictionary@5.1.14

## 5.3.2

### Patch Changes

- Updated dependencies [1a13828]
- Updated dependencies [f95a90c]
  - @tonaljs/note@4.12.9
  - @tonaljs/range@4.9.10
  - @tonaljs/voice-leading@5.2.2
  - @tonaljs/chord@6.5.2
  - @tonaljs/voicing-dictionary@5.1.13

## 5.3.1

### Patch Changes

- 90f13ee: Document the `maxLeap` rule as it works since the last fix: a candidate is skipped when it needs a larger move from every voicing the path can be at in the chord before, and a skipped candidate doesn't lead the next chord
- 9407d57: Fix `VoiceLeading.path` and `Voicing.sequence` with `maxLeap`: the path could go through a candidate skipped for its large move, and the chords before it came back as `[]` with an infinite cost
- Updated dependencies [90f13ee]
- Updated dependencies [9407d57]
  - @tonaljs/voice-leading@5.2.1
  - @tonaljs/voicing-dictionary@5.1.12
  - @tonaljs/chord@6.5.1
  - @tonaljs/note@4.12.8
  - @tonaljs/range@4.9.9

## 5.3.0

### Minor Changes

- f7f99c8: Found while building the voicings app:

  - A chord a template gives nothing for (no form for its family, such as a dominant with `"so-what"` or a triad with `"rootless"`, or no form that fits the range) is voiced by the rules with the same options, instead of `[]`. An unknown template name still gives `[]`.
  - When there are more voices than tones, the root or the 5th is doubled, and every mix is a candidate (it was the root first, then the 5th). A triad in four voices can now double the 5th, so `{ voices: 4, spacing: "drop2" }` voices D as F#3 A3 D4 A4 in C3–C5. A fixed top note is still doubled first, and the 3rd and the 7th are not doubled.

- 4866365: `Voicing.get(chord, options)` and `Voicing.search(chord, options)` voice any chord tonal can parse, by rules instead of a dictionary. By default a voicing has the notes of the symbol, in root position near the middle of C3–C5 (`Voicing.get("C7")` is `C4 E4 G4 Bb4`). Options: `voices` (a number or a range per voice), `extensions` (degrees or `"available"`), `bass` (`"none"`, `"root"`, `"external"`), `range`, `bassRange`, `top`, `degrees`, `previous`, `metric`, `anchor` and `mode`, `lowIntervals`. The rules (tensions by chord family, doubling, low interval limits, the cost of each voicing) are documented in the README with their sources (Levine, DeGreg, Jazzology, Novello, Dobbins, Richards, Lindsay, Tymoczko).

  **Migration:** `Voicing.get(chord)` and `Voicing.search(chord)` without a range now use the new rules, so their results change (`Voicing.get("Dm7")` was `F3 A3 C4 E4`, now `D3 F3 A3 C4`). Pass a range array as the second argument for the old dictionary voicings (`Voicing.get("Dm7", ["C3", "C5"])`), which are deprecated and will be removed in tonal 7. For rootless jazz voicings with the new rules, use `{ voices: 4, extensions: "available", bass: "external" }`. `Voicing.sequence` is unchanged for now.

  `@tonaljs/voicing-dictionary` exports its `VoicingDictionary` type.

- 8cb2ad2: `Voicing.sequence(chords, options)` voices a progression with the options of `Voicing.get`, for every chord or per chord (`{ chord: "G7", voices: 5 }`), and chooses the smoothest path over the whole progression with `VoiceLeading.path` (exact, not greedy). Each step costs the voice-leading distance plus the voicing's own register and spacing cost; `maxLeap` limits the move of each voice.

  **Migration:** `Voicing.sequence(chords)` without a range now uses the new rules, so its results change. Pass a range array as the second argument for the old dictionary voicings, which are deprecated and will be removed in tonal 7.

- 8d007fe: Spacing of voicings, measured in chord steps (Dmitri Tymoczko, _Tonality: An Owner's Manual_):

  - The `spacing` option of `Voicing.get`, `search` and `sequence` keeps only voicings with a spacing: `"close"`, `"open"`, `"drop2"`, `"drop3"`, `"drop24"` (Gary Lindsay, _Jazz Arranging Techniques_, ch. 11), `"spread"` (ch. 16), `"block"` (close under the top note, doubled an octave below), or the chord steps between neighbour voices (`[2, 1, 2]`).
  - `Voicing.analyze(notes, chord?)` describes a voicing: notes, bass, top, span, chord steps, the named spacing, and the degree of each note.
  - `Voicing.invert(notes, n)` moves every voice along the voicing's own notes, keeping its spacing.
  - `Voicing.drop(notes, n)` lowers voices an octave, counting from the top.

- 58b37c1: Voicing templates: the `template` option of `Voicing.get`, `search` and `sequence` fixes the order of a voicing's notes as chord degrees (`"3-5-7-9"`, `"R | 3-7-9"`), or names a template of tonal's catalogue: `shell`, `guide-tones`, `rootless`, `rootless-spread`, `so-what`, `fourths`, `upper-structure` (and `-II`, `-bIII`, `-bV`, `-bVI`, `-VI`) and `triad-over-root`. Each catalogue template is in two or more jazz piano books (Levine, DeGreg, Jazzology, Haerle, Richards, Mantooth, Siskind, Harrison), cited in the README and the JSDoc. `Voicing.templates()` lists the names.
- dd77b64: A voicing that carries its own bass (`bass: "none"`) prefers root position on every chord of a sequence, and with `previous`, not only without context: its lowest note is heard as the bass (C E A alone sounds like Am/C). The preference is soft. For triads that invert over a root, use a bass part: `{ bass: "root", voices: 3 }`. Checked on Phil DeGreg's ii–V–I with alternating A and B forms: 11 of 16 with the book's voicings (9 before).

  The weights of the voicing cost are in one documented place, and the README says how they were checked: against the voicings of Phil DeGreg's _Jazz Keyboard Harmony_, keeping the textbook results of the tests (they didn't change).

### Patch Changes

- 732fe81: Deprecations, removed in tonal 7:

  - **`@tonaljs/voicing-dictionary` (`VoicingDictionary`):** voicings are now generated by rules and templates. Use `Voicing.get`, `search` or `sequence` with options (`voices`, `extensions`, `bass`, `template`); the rootless "left hand" voicings are `{ template: "rootless" }`.
  - **The positional forms of `Voicing.get`, `search` and `sequence`** (a range array as second argument): use the options object.
  - **`VoiceLeading.topNoteDiff` and the `VoiceLeadingFunction` type:** use `VoiceLeading.path`, or `previous` in `Voicing.get` and `sequence`.

  They keep working, unchanged. `llms-api.txt` marks a deprecated overload on its own line instead of the whole function.

- Updated dependencies [6d3c02c]
- Updated dependencies [1bc3aff]
- Updated dependencies [85a4f22]
- Updated dependencies [732fe81]
- Updated dependencies [4866365]
  - @tonaljs/chord@6.5.0
  - @tonaljs/voicing-dictionary@5.1.11
  - @tonaljs/voice-leading@5.2.0

## 5.2.3

### Patch Changes

- Updated dependencies [a13e397]
- Updated dependencies [94b2e44]
  - @tonaljs/chord@6.4.0
  - @tonaljs/voicing-dictionary@5.1.10

## 5.2.2

### Patch Changes

- Updated dependencies [aa4ab10]
- Updated dependencies [1cf932e]
  - @tonaljs/chord@6.3.2
  - @tonaljs/voice-leading@5.1.8
  - @tonaljs/voicing-dictionary@5.1.9
  - @tonaljs/note@4.12.7
  - @tonaljs/range@4.9.8

## 5.2.1

### Patch Changes

- Updated dependencies [a328946]
  - @tonaljs/chord@6.3.1
  - @tonaljs/voicing-dictionary@5.1.8
  - @tonaljs/note@4.12.6
  - @tonaljs/range@4.9.7
  - @tonaljs/voice-leading@5.1.7

## 5.2.0

### Minor Changes

- b2c7821: **Behaviour change.** `Voicing.get` now returns `[]` when no voicing is found (it was `undefined`); check `voicing.length === 0` instead of `!voicing` or `??`, because `[]` is truthy. `Voicing.search` without a dictionary now searches `VoicingDictionary.all` (it was `VoicingDictionary.triads`), the same default as `Voicing.get`, so it returns more results:

  |                           | before      | now          |
  | ------------------------- | ----------- | ------------ |
  | `Voicing.search("Cmaj7")` | `[]`        | two voicings |
  | `Voicing.get("C13")`      | `undefined` | `[]`         |

  `Voicing.sequence` keeps `[]` at the position of chords without voicing, and voice-leads the next chord from the last chord that had a voicing

### Patch Changes

- Updated dependencies [1f86506]
- Updated dependencies [3d5530d]
- Updated dependencies [09043d6]
- Updated dependencies [d880522]
- Updated dependencies [f2cecb3]
- Updated dependencies [d81d784]
- Updated dependencies [99ee8a1]
- Updated dependencies [f2cecb3]
- Updated dependencies [bb8889d]
- Updated dependencies [6c44917]
  - @tonaljs/chord@6.3.0
  - @tonaljs/interval@5.2.0
  - @tonaljs/range@4.9.6
  - @tonaljs/note@4.12.5
  - @tonaljs/voicing-dictionary@5.1.7
  - @tonaljs/voice-leading@5.1.6

## 5.1.6

### Patch Changes

- Updated dependencies [875f1b7]
- Updated dependencies [f3b53a4]
- Updated dependencies [80a12e3]
  - @tonaljs/interval@5.1.2
  - @tonaljs/note@4.12.4
  - @tonaljs/range@4.9.5
  - @tonaljs/chord@6.2.2
  - @tonaljs/voice-leading@5.1.5
  - @tonaljs/voicing-dictionary@5.1.6

## 5.1.5

### Patch Changes

- 4694a12: - Build `dist/index.js` and `dist/index.d.ts` again, so the `main` and `types` entries of every package resolve. Since the tsdown migration the build wrote `index.cjs` and `index.d.cts` instead, and `require("tonal")` or `import "tonal"` in Node failed with "Cannot find module".
- Updated dependencies [4694a12]
  - @tonaljs/chord@6.2.1
  - @tonaljs/interval@5.1.1
  - @tonaljs/note@4.12.3
  - @tonaljs/range@4.9.4
  - @tonaljs/voice-leading@5.1.4
  - @tonaljs/voicing-dictionary@5.1.5

## 5.1.4

### Patch Changes

- Updated dependencies [9aeb912]
  - @tonaljs/chord@6.2.0
  - @tonaljs/voicing-dictionary@5.1.4
  - @tonaljs/note@4.12.2
  - @tonaljs/voice-leading@5.1.3
  - @tonaljs/range@4.9.3

## 5.1.3

### Patch Changes

- @tonaljs/chord@6.1.2
- @tonaljs/voicing-dictionary@5.1.3

## 5.1.2

### Patch Changes

- @tonaljs/note@4.12.1
- @tonaljs/range@4.9.2
- @tonaljs/voice-leading@5.1.2
- @tonaljs/voicing-dictionary@5.1.2

## 5.1.1

### Patch Changes

- Updated dependencies [b791283]
  - @tonaljs/note@4.12.0
  - @tonaljs/chord@6.1.1
  - @tonaljs/voice-leading@5.1.1
  - @tonaljs/voicing-dictionary@5.1.1
  - @tonaljs/range@4.9.1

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

- Updated dependencies [b113754]
- Updated dependencies [3cd5f16]
- Updated dependencies [56d89f7]
  - @tonaljs/range@4.9.0
  - @tonaljs/note@4.11.0
  - @tonaljs/voicing-dictionary@5.1.0
  - @tonaljs/voice-leading@5.1.0
  - @tonaljs/interval@5.1.0
  - @tonaljs/chord@6.1.0

## 5.0.3

### Patch Changes

- Updated dependencies [97f01d4]
- Updated dependencies [48fecc4]
  - @tonaljs/chord@6.0.0
  - @tonaljs/interval@5.0.0
  - @tonaljs/voicing-dictionary@5.0.3
  - @tonaljs/note@4.10.3
  - @tonaljs/range@4.8.4
  - @tonaljs/voice-leading@5.0.3

## 5.0.2

### Patch Changes

- Dependencies between packages are now fixed
- Updated dependencies
  - @tonaljs/voicing-dictionary@5.0.2
  - @tonaljs/voice-leading@5.0.2
  - @tonaljs/interval@4.8.2
  - @tonaljs/chord@5.0.3
  - @tonaljs/range@4.8.3
  - @tonaljs/note@4.10.2

## 5.0.1

### Patch Changes

- Named type was renamed to NamedPitch. Add old export for backwards compatibility
- Updated dependencies
  - @tonaljs/chord@5.0.1
  - @tonaljs/interval@4.8.1
  - @tonaljs/note@4.10.1
  - @tonaljs/range@4.8.2
  - @tonaljs/voice-leading@5.0.1
  - @tonaljs/voicing-dictionary@5.0.1

## 5.0.0

### Major Changes

- 15017c0: First published version

### Patch Changes

- Updated dependencies [15017c0]
  - @tonaljs/voicing-dictionary@5.0.0
  - @tonaljs/voice-leading@5.0.0

## 4.8.1

### Patch Changes

- Updated dependencies [b07a54c0]
  - @tonaljs/chord@5.0.0
  - @tonaljs/voicing-dictionary@4.8.1

## 4.8.0

### Minor Changes

- - fix time signature parsing
  - add support for irrational time signatures
  - add option `assumePerfectFifth` to `Chord.detect` function

### Patch Changes

- Updated dependencies
  - @tonaljs/chord@4.8.0
  - @tonaljs/interval@4.8.0
  - @tonaljs/note@4.8.0
  - @tonaljs/range@4.8.0
  - @tonaljs/voice-leading@4.8.0
  - @tonaljs/voicing-dictionary@4.8.0

## 4.7.2

### Patch Changes

- Unify package versions
- Updated dependencies
  - @tonaljs/chord@4.7.2
  - @tonaljs/interval@4.7.2
  - @tonaljs/note@4.7.2
  - @tonaljs/range@4.7.2
  - @tonaljs/voice-leading@4.7.2
  - @tonaljs/voicing-dictionary@4.7.2

## 4.7.1

### Patch Changes

- fix npm publish problem
- Updated dependencies
  - @tonaljs/chord@4.7.1
  - @tonaljs/interval@4.7.1
  - @tonaljs/note@4.7.1
  - @tonaljs/range@4.7.1
  - @tonaljs/voice-leading@4.7.1
  - @tonaljs/voicing-dictionary@4.7.1

## 4.7.0

### Minor Changes

- b120fc42: Publish tonal in `tonal` package. So use `npm install tonal` instead of `npm install @tonaljs/tonal`

### Patch Changes

- fix memory leak
- Updated dependencies
- Updated dependencies [b120fc42]
  - @tonaljs/chord@4.7.0
  - @tonaljs/interval@4.7.0
  - @tonaljs/note@4.7.0
  - @tonaljs/range@4.7.0
  - @tonaljs/voice-leading@4.7.0
  - @tonaljs/voicing-dictionary@4.7.0

## 4.6.6

### Patch Changes

- Bug fixing
- Updated dependencies
  - @tonaljs/chord@4.6.10
  - @tonaljs/interval@4.6.10
  - @tonaljs/note@4.6.10
  - @tonaljs/range@4.6.10
  - @tonaljs/voice-leading@4.6.6
  - @tonaljs/voicing-dictionary@4.6.6
