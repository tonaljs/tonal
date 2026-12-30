# @tonaljs/progression ![tonal](https://img.shields.io/badge/@tonaljs-progression-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/progression.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/progression)

> Roman numerals to chords and back, and the named progressions of jazz (ii–V–I, turnarounds…) in any key

```js
import { Progression } from "tonal";

Progression.fromRomanNumerals("C", ["IMaj7", "IIm7", "V7"]); // => ["CMaj7", "Dm7", "G7"]
```

## Usage

ES6:

```js
import { Progression } from "tonal";
```

node:

```js
const { Progression } = require("tonal");
```

## API

### `Progression.fromRomanNumerals`

`fromRomanNumerals(keyTonic: string, chordProgression: string[]) => string[]`

Given a tonic and a chord progression expressed in roman numeral analysis chords, returns the progression expressed in leadsheet chords.

```js
Progression.fromRomanNumerals("C", ["IMaj7", "IIm7", "V7"]);
// => ["CMaj7", "Dm7", "G7"]
```

A lowercase roman numeral is a minor chord, unless its chord type already has a quality (like `viio`, `viidim7`, `iim7` or `ii+`). Every spelling of a chord type gives the same chord (`iimaj7` and `iiMaj7` are both minor-major sevenths, and `viio7` and `viidim7` are both diminished sevenths):

```js
Progression.fromRomanNumerals("C", ["I", "vi", "ii7", "V7", "viio"]);
// => ["C", "Am", "Dm7", "G7", "Bo"]
```

With alterations, the third becomes minor and the rest of the chord type is kept: `ii7b9` is `Dm7b9`, and `ii7b5` is `Dm7b5` (half-diminished). A chord type with a `#9` stays as written (`ii7#9` is `D7#9`), since its minor third would be the same note as the `#9`.

An applied (secondary) chord, like `V7/V`, is a chord on a degree of another degree's major scale. Applied chords can nest:

```js
Progression.fromRomanNumerals("C", ["I", "V7/ii", "ii", "V7/V", "V7", "I"]);
// => ["C", "A7", "Dm", "D7", "G7", "C"]
Progression.fromRomanNumerals("C", ["viio7/V", "V/V/V"]);
// => ["F#o7", "A"]
```

A chord type can also be a listed type plus alterations, like in `Chord.get`:

```js
Progression.fromRomanNumerals("C", ["V7(b9)", "IV(add9)", "ii(add9)"]);
// => ["G7(b9)", "F(add9)", "Dm(add9)"]
```

A bass after a slash is a degree of the chord, so it transposes with it (`I/3` is `C/E` in C and `G/B` in G):

- Without accidentals, it's the note of the chord with that number: `ii7/3` is `Dm7/F` and `V7/7` is `G7/F`. If the chord doesn't have it, it's counted from the major scale of the chord root: `vi/7` is `Am/G#`.
- With accidentals, it's always counted from the major scale of the chord root: `I/b7` is `C/Bb`, and `ii7/b3` is also `Dm7/F`.

```js
Progression.fromRomanNumerals("C", ["vi", "vi/7", "vi/b7", "vi/6"]);
// => ["Am", "Am/G#", "Am/G", "Am/F#"]
```

The bass can also be a note name (`I/E` is `C/E`), which doesn't transpose. `I6/9` is a 6/9 chord. A numeral whose chord type isn't a known chord type gives an empty string:

```js
Progression.fromRomanNumerals("C", ["I/3", "I/E", "V65", "It6"]);
// => ["C/E", "C/E", "", ""]
```

### `Progression.toRomanNumerals`

`toRomanNumerals(keyTonic: string, chordProgression: string[]) => string[]`

The opposite of `fromRomanNumerals`. Given a tonic and a chord progression expressed in leadsheet chords, returns the progression using roman numeral analysis chords. The bass of a slash chord is a degree of the major scale of the chord root: `C/E` is `I/3`, `C/Bb` is `I/b7` and `Dm7/F` is `IIm7/b3` in C. A bass that clashes with the chord's own third, fifth, sixth or seventh keeps its note name: `Dm7/F#` is `IIm7/F#`, because the `3` of `IIm7` is F.

```js
Progression.toRomanNumerals("C", ["CMaj7", "Dm7", "G7"]);
// => "IMaj7", "IIm7", "V7"]
```

## Named progressions

A catalogue of the progressions jazz (and some pop and blues) is made of, and a search for them in any key.

### `Progression.patterns`

`patterns() => Pattern[]`

The catalogue: each pattern has its `name`, its `aliases`, its `numerals` (one per chord, from the tonic) and its `family` (cadence, turnaround, launcher, pop, blues).

```js
Progression.patterns()[2];
// => { name: "ii–V–I", aliases: ["two-five-one", "regular cadence", "cadence"], numerals: ["IIm7|IIm7b5", "V7|V7sus4", "Imaj7|Im7"], family: "cadence" }
```

A numeral is a degree and a chord type, and `|` separates alternatives. A chord fits when it's on that degree and has the same family (`Chord.get(symbol).family`): `"IIm7|IIm7b5"` takes Dm7, Dm9 or Dm7b5 in C, and `"Imaj7|Im7"` a major or a minor tonic (C6, Cmaj9, Cm6…). Numerals are read from the major scale of the tonic, as in `fromRomanNumerals`.

Names are the common ones when there is one (ii–V–I, backdoor cadence), and the numerals otherwise. The aliases include the names of John Elliott's _Insights in Jazz_ and Conrad Cork's _Harmony with LEGO Bricks_ ("POT", "SPOT", "long cadence", "dogleg"…).

The catalogue is ordered by use: the share of a corpus of 1,454 jazz standards (lead-sheet charts) with each pattern at least once, found with `Progression.find`. Pop and blues come last, by the whole corpus of 6,627 lead sheets.

| Pattern          | Alias                | Jazz standards with it |
| ---------------- | -------------------- | ---------------------- |
| V–I              | perfect cadence      | 90%                    |
| ii–V             | two-five             | 89%                    |
| ii–V–I           | regular cadence      | 80%                    |
| VI7–ii–V         | dropback launch      | 56%                    |
| II7–V7           | slow launcher        | 46%                    |
| iii–VI7–ii–V     | SPOT                 | 40%                    |
| VI7–ii–V–I       | dropback             | 39%                    |
| II7–ii–V         | dogleg launch        | 32%                    |
| iii–VI7–ii–V–I   | long cadence         | 27%                    |
| bII7–I           | tritone substitution | 20%                    |
| I–vi–ii–V        | turnaround           | 18%                    |
| I–VI7–ii–V       | POT                  | 14%                    |
| backdoor cadence | iv–bVII7–I           | 7%                     |

In the same corpus, I–IV–V is in 21% of bluegrass songs and 16% of pop songs, and I7–IV7–I7 in 51% of blues.

### `Progression.find`

`find(chords: string[], pattern: string | string[], options?: { literal?: boolean, patterns?: PatternLike[] }) => PatternMatch[]`

Every place a pattern appears in a list of chords, in any key: its first chord (`start`), how many chords it spans (`length`), the `tonic` its numerals are read from, and its `name`. The pattern is a name or alias (case and dashes don't matter), or numerals.

```js
Progression.find(["Em7", "A7", "Dm7", "G7", "Cmaj7"], "ii–V–I");
// => [{ name: "ii–V–I", start: 2, length: 3, tonic: "C" }]
Progression.find(["Em7", "A7", "Dm7", "G7", "Cmaj7"], "long cadence")[0].tonic; // => "C"
Progression.find(["Fm7", "Bb7", "Ebmaj7", "Ebmaj7"], "IIm7 V7 Imaj7");
// => [{ name: "", start: 0, length: 4, tonic: "Eb" }]
```

- A chord repeated right after itself (same root, same family) is held: the match spans its repeats.
- Matches can overlap: a ii–V–I contains a ii–V.
- A match doesn't end on a minor tonic followed by its dominant (a minor chord on the I, then a dominant a fourth up): that chord is a ii. In Em7 A7 Dm7 G7 Cmaj7 the only ii–V–I is the one in C, and `"IIm7 V7 Im7"` finds nothing. With `{ literal: true }` the numerals are matched as written: `find(chords, "IIm7 V7 Im7", { literal: true })` gives the one in D minor.
- To find patterns in a chart: `Progression.find(Chart.chords(chart).map((c) => c.value), "ii–V–I")`.

### `Progression.fromPattern`

`fromPattern(pattern: string | string[], tonic: string, options?: { patterns?: PatternLike[] }) => string[]`

The chords of a pattern in a key: the first alternative of each numeral.

```js
Progression.fromPattern("ii–V–I", "F"); // => ["Gm7", "C7", "Fmaj7"]
Progression.fromPattern("long cadence", "Bb"); // => ["Dm7", "G7", "Cm7", "F7", "Bbmaj7"]
Progression.fromPattern("andalusian cadence", "A"); // => ["Am", "G", "F", "E"]
```

### A catalogue of your own

`find` and `fromPattern` look names up in `Progression.patterns()`, or in the catalogue of the `patterns` option, which takes its place. To add patterns, extend the catalogue; a pattern needs a `name` and `numerals`, and can have `aliases`:

```js
const patterns = [
  ...Progression.patterns(),
  { name: "three-four", numerals: ["IIIm7", "IVmaj7"] },
];
Progression.find(["Em7", "Fmaj7", "C"], "three-four", { patterns });
// => [{ name: "three-four", start: 0, length: 2, tonic: "C" }]
Progression.fromPattern("three-four", "F", { patterns }); // => ["Am7", "Bbmaj7"]
```

The option doesn't change the catalogue: each call says which one it uses.

## Tonal centres

### `Progression.keys`

`keys(chords: (string | { value, duration?, bar? })[], options?: { change?: number }) => string[]`

The key of each chord of a progression: where it modulates, and where it only borrows. A secondary dominant keeps the key it's in; a cadence somewhere else moves.

```js
Progression.keys(["Cmaj7", "A7", "Dm7", "G7", "Cmaj7"]);
// => ["C major", "C major", "C major", "C major", "C major"]
Progression.keys(["Cm7", "F7", "Bbmaj7", "Ebmaj7", "Am7b5", "D7", "Gm6"]);
// => ["Bb major", "Bb major", "Bb major", "Bb major", "G minor", "G minor", "G minor"]
```

The chords are symbols, or chords in time as `Chart.chords(chart)` gives them (`{ value, duration, bar }`, a duration in quarter notes): then how long a chord lasts and where it falls in the bar count too. To read a chart: `Progression.keys(Chart.chords(chart))`. The most common key of a song is its reference key.

The rules:

1. **What a chord can be in a key.** Each chord scores each of the 24 keys by its degree from the tonic and its class: major (C, Cmaj7, C6), minor (Cm7), minor tonic (Cm6, CmMaj7), dominant (C7), sus dominant (C7sus4), half-diminished, diminished.

   | In a major key                                                                                         | Score | In a minor key                             | Score |
   | ------------------------------------------------------------------------------------------------------ | ----- | ------------------------------------------ | ----- |
   | I, I7, V7                                                                                              | 3     | i (minor or minor tonic), V7               | 3     |
   | IV7, V7sus4                                                                                            | 2.5   | iiø                                        | 2.5   |
   | ii, iii, vi, IV                                                                                        | 2     | bIII, iv, bVI, V7sus4                      | 2     |
   | VI7                                                                                                    | 1.5   | bVII7, vii°                                | 1.5   |
   | bII7, II7, III7, bVI7, bVII7, i minor tonic, #i°, biii°, iiø, iv (minor or minor tonic), V, viiø, vii° | 1     | I, ii, v, bII7, II7, bIII7, IV7, VIø, bVII | 1     |
   | i, bIII7, iiiø, #ivø, #iv°, v, bVI, viø, bVII, VII7                                                    | 0.5   | I7, bII, IV, VII7                          | 0.5   |
   | anything else                                                                                          | −1    | anything else                              | −1    |

   I7 and IV7 score as tonic and subdominant, as in the blues (a 12-bar blues in F reads all in F). The full table is in `keys.ts`.

2. **Cadences.** A dominant resolving down a fifth to a major or minor chord adds 2 to the key it lands in, on the dominant, the landing and the ii before; not when the landing is a ii itself (a minor chord followed by its dominant).
3. **Time.** With durations, a chord's score is weighted by its duration against the song's median duration (at most 4 times): a tonic held for four bars counts more than a passing chord. A dominant's isn't: it's tension however long it lasts (four bars of F7 are still the V of Bb, not a key of F). A chord that isn't the first of its bar weighs 3/4. Symbols alone all weigh 1.
4. **Changing key costs `change`** (4 by default). The keys are the path through the chords with the highest total score, so one chord rarely moves the key and a cadence does. On a tie, a chord stays in the key before: a pivot chord belongs to the key it comes from (`Progression.keyAreas` puts it in both).
5. **Spelling.** A key is spelled as a chord on its tonic spells it (Gbmaj7 gives "Gb major"); otherwise with flats for majors (Db, Gb, Ab) and the usual minors (C#, F#, G#).
6. A chord repeated right after itself counts once (with their durations added); a symbol that isn't a chord takes the key of the chord before (`""` before the first chord).

It's a model of functional harmony. How often the most common key is the annotated key of a tune, on jazz data the scores and weights weren't chosen on:

| Data                                                                          | Symbols | In time |
| ----------------------------------------------------------------------------- | ------- | ------- |
| Weimar Jazz Database, 276 tunes (their chord changes, each bar split equally) | 80%     | 84%     |
| JAAH, 110 recordings (their chords as played)                                 | 83%     | 84.5%   |

The scores and the time weights were chosen on a corpus of 1,454 lead sheets of jazz standards, where it's the key written on the chart for 76.5% of them as symbols and 78% in time (83% of their 12-bar blues), and checked against 16 songs analysed in Elliott's book. On classical scores with expert analyses (the DCML corpora: Beethoven, Mozart, Chopin, Dvořák), the key of each chord is the expert's local key for 69% of the chords (70% in time); there I7 is more often a V of IV. Its limits: modal tunes (there are no cadences to find); a ii–V to the IV reads as a move to the IV key, where some analyses keep the key (Cherokee's Fm7 Bb7 Ebmaj7, in Eb); as symbols, a tonic held at the start counts once, so a cadence elsewhere right after can take it.

### `Progression.keyAreas`

`keyAreas(chords: (string | { value, duration?, bar? })[], options?: { change?: number }) => { key: string, start: number, end: number }[]`

The key areas of a progression, as `Progression.keys` reads them: each key with its chords, from `start` to `end` (exclusive). Where the music modulates through a pivot chord, a chord that belongs to both keys, the two areas overlap on it:

```js
Progression.keyAreas(["Cm7", "F7", "Bbmaj7", "Ebmaj7", "Am7b5", "D7", "Gm6"]);
// => [{ key: "Bb major", start: 0, end: 4 }, { key: "G minor", start: 3, end: 7 }]
// Ebmaj7 is the IV of Bb and the bVI of G minor
Progression.keyAreas(["Bbmaj7", "Abm7", "Db7", "Gbmaj7"]);
// => [{ key: "Bb major", start: 0, end: 1 }, { key: "Gb major", start: 1, end: 4 }]
// straight into a cadence: no pivot
```

At each change of key, the chords next to it (walking back from the change, then forward) that score 2 or more in both keys (I, I7, V7, IV7, ii, iii, IV, vi in a major key; i, V7, iiø, bIII, iv, bVI in a minor key) are pivots, except a chord a cadence lands on, which belongs to its key. Jazz standards mostly modulate straight into a ii–V, so most areas don't overlap: in time, 5 of the 16 songs of the check above have pivots (Bbm7 in All the Things You Are, iv of F minor and ii of Ab; Cm7 and Ebmaj7 in Autumn Leaves; F7 in Honeysuckle Rose's bridge, I7 of F and V7 of Bb).

## References

- [Roman numeral analysis](https://en.wikipedia.org/wiki/Roman_numeral_analysis)
- [Leadsheet chord symbols](https://en.wikipedia.org/wiki/Lead_sheet)
- John A. Elliott, _Insights in Jazz: An Inside View of Jazz Standard Chord Progressions_ (2009), and Conrad Cork, _The New Guide to Harmony with LEGO Bricks_: the names of many patterns
