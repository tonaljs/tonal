# @tonaljs/chord-detect ![tonal](https://img.shields.io/badge/@tonaljs-chord_detect-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/chord-detect.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/chord-detect)

## Usage

With ES6 `import`:

```js
import { Chord } from "tonal";
```

With ES5 `require`:

```js
const { Chord } = require("tonal");
```

Standalone:

```js
import { detect } from "@tonaljs/chord-detect";
```

## API

### `Chord.detect(notes: string[], options?: { assumePerfectFifth?: boolean, missingFifth?: boolean, compose?: boolean, exclude?: string[] }) => string[]`

Get the chord names of a list of notes, most likely first. Examples:

```js
Chord.detect(["D", "F#", "A", "C"]); // => ["D7"]
Chord.detect(["F#", "A", "C", "D"]); // => ["D7/F#"]
Chord.detect(["A", "C", "D", "F#"]); // => ["D7/A"]
Chord.detect(["E", "G#", "B", "C#"]); // => ["E6", "C#m7/E"]
```

The bass is the first note, or the lowest one when every note has an octave, so the order of notes with octaves doesn't matter:

```js
Chord.detect(["A3", "C4", "F3"]); // => ["FM", "Am#5/F"]
Chord.detect(["A", "C", "F"]); // => ["FM/A", "Am#5"]
```

A chord with a third and a seventh is often played without its fifth. When the notes over a root have no name, but have one with a perfect fifth added, they're named after that chord with `no5`. Chord types without fifth that are listed keep their name (`C7no5`, `C9no5`):

```js
Chord.detect(["C", "E", "B"]); // => ["Cmaj7no5"]
Chord.detect(["C", "Eb", "Bb", "D"]); // => ["Cm9no5"]
Chord.detect(["C", "E", "Bb", "D"]); // => ["C9no5"]
```

When the notes over the bass have no chord type, they're named as a chord type plus tensions, the way `Chord.get` reads symbols: the chord type with a third (or a suspension) and a sixth or seventh that has most of the notes, then the other notes as `b9`, `#9`, `#11`, `b13` and, in parentheses, `9`, `11`, `13`. Every other note must be one of those tensions, and a degree can't be both natural and altered (`b9` with `9`). When running the tensions on would read as another chord type, they all go in parentheses (`9b13` is a chord type without its fifth, so the chord with its fifth is `C9(b13)`):

```js
Chord.detect(["C", "Eb", "G", "B", "D", "F#"]); // => ["CmM9#11"]
Chord.detect(["C", "E", "G", "Bb", "F#", "A"]); // => ["C7#11(13)"]
Chord.detect(["C", "Eb", "G", "Bb", "Db"]); // => ["Cm7b9", "Eb7add6/C"]
```

Names are ranked:

1. Chords over the bass, then inversions (slash chords), then chords without their fifth (`Cmaj7no5`, then `Cmaj7no5/E`).
2. Unusual readings go last, after inversions. A reading is unusual (a rule adapted from [sharp11](https://github.com/jsrmath/sharp11)) when it has no perfect fifth and doesn't state an altered one (except dominant chords without fifth, like `C7no5`), when it has a fifth, a minor third and a minor sixth, when it's a sixth chord with an added fourth, or when it's the diminished seventh with a major seventh (`o7M7`). So E G C is C major in first inversion, not `Em#5`, and C F Bb Eb is `F7sus4/C`, not the quartal chord:

```js
Chord.detect(["E4", "G4", "C5"]); // => ["CM/E", "Em#5"]
Chord.detect(["E", "G", "B", "C"]); // => ["Cmaj7/E", "Emb6"]
Chord.detect(["C", "F", "Bb", "Eb"]); // => ["F7sus4/C", "Bbsus24/C", "Cquartal"]
```

3. A chord type with tensions over the bass (only over the bass) goes before the inversions when it has one tension, since the bass is the root by default, and after the inversions that have every note when it has more, or when its chord type is usually another chord's inversion or upper notes: a diminished seventh (C D Eb Gb A is `D7b9/C`, not `Cdim7(9)`), a sixth chord (C Eb F G A is `F9/C`) or an augmented one; the names of listed chord types keep their order among themselves:

```js
Chord.detect(["C", "Eb", "G", "Bb", "Db"]); // => ["Cm7b9", "Eb7add6/C"]
Chord.detect(["C", "Eb", "F", "G", "Ab", "Bb"]).slice(0, 2); // => ["Fm11/C", "Abmaj13/C"]
```
4. Among names with the same notes over the same root, the one whose intervals spell the given notes goes first:

```js
Chord.detect(["Eb", "G", "B", "D"]); // => ["Ebmaj7#5", "EbM7b6", ...]
Chord.detect(["Eb", "G", "Cb", "D"]); // => ["EbM7b6", "Ebmaj7#5", ...]
```

Every name parses back with `Chord.get` to the same notes and bass.

This function is also exposed in [`Chord`](/packages/chord) module.

#### Options

- `assumePerfectFifth`: names a chord whose fifth is missing as if it had it, without `no5`

```js
detect(["D", "F", "C"], { assumePerfectFifth: true }); // => ["Dm7"]
detect(["D", "F", "C"], { assumePerfectFifth: false }); // => ["Dm7no5"]
```

- `missingFifth`: `false` leaves out the chords without their fifth, so every name is a listed chord type (`true` by default)

```js
detect(["D", "F", "C"], { missingFifth: false }); // => []
```

- `compose`: `false` leaves out chord types with tensions (`true` by default)

```js
detect(["C", "Eb", "G", "Bb", "Db"], { compose: false }); // => ["Eb7add6/C"]
```

- `exclude`: chord types to leave out, by name or alias (also as bases for tensions)

```js
detect(["C", "F", "Bb", "Eb"], { exclude: ["quartal"] }); // => ["F7sus4/C", "Bbsus24/C", "Cm7add11no5"]
```
