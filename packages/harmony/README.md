# @tonaljs/harmony ![tonal](https://img.shields.io/badge/@tonaljs-harmony-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/harmony.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/harmony)

> Chords and keys from notes: the chords that explain some notes, and chords and keys over time

Give it the notes of a piece, as events, and it finds its chords and keys over time, decided together:

```js
import * as Harmony from "@tonaljs/harmony";

const chord = (notes, start) =>
  notes.map((value) => ({ value, start, duration: 4 }));
const notes = [
  ...chord(["D3", "F4", "A4", "C5"], 0),
  ...chord(["G2", "F4", "B4", "D5"], 4),
  ...chord(["C3", "E4", "G4", "B4"], 8),
];

const { chords, keys } = Harmony.analyze(notes, { meter: "4/4" });
chords.map((c) => c.value); // => ["Dm7", "G7", "Cmaj7"]
chords[1].start; // => [4, 1]
keys; // => [{ value: "C major", start: [0, 1], duration: [12, 1] }]
```

Or the chords that best explain a handful of notes, with no time involved:

```js
Harmony.match(["C4", "E4", "G4", "Bb4"])[0].name; // => "C7"
const rootless = ["E3", "Bb3", "D4", "A4"];
Harmony.match(rootless, { bass: "C", limit: 2 }).map((c) => c.name); // => ["C7", "Am"]
```

It reads notes, not audio, and it doesn't play anything: tonal computes.

## Usage

Experimental: `@tonaljs/harmony` is at 0.x and isn't part of `tonal` yet, so a minor version can change its API, and its weights can change as it's measured on more music. Install it on its own:

```bash
npm i @tonaljs/harmony
```

```js
import * as Harmony from "@tonaljs/harmony";
// or only the functions you use
import { analyze, match } from "@tonaljs/harmony";
```

A MIDI file, with `@tonaljs/midi-file`: its notes held by the sustain pedal, without the drums (channel 10), and its bars:

```js
import * as MidiFile from "@tonaljs/midi-file";

const file = MidiFile.read(bytes);
const events = MidiFile.events(file, { sustain: true }).filter(
  (e) => e.channel !== 9,
);
const { chords, keys } = Harmony.analyze(events, {
  chart: MidiFile.chart(file),
});
```

## How it works

### The chord model

Under a chord, every pitch class has a probability:

- its chord tones share `1 − outside − tension` (most of it);
- its available tensions, those of `Chord.tensions` (the 9, #11 and 13 of a maj7; the b9, 9, #9, #11, b13 and 13 of a 7), share `tension`;
- every other pitch class shares `outside`.

And the bass has its own: the root `bassRoot`, another chord tone the rest but 0.05, anything else 0.05.

A chord's score for some notes is the log-probability of their pitch classes under it, each weighed by how much it sounds, plus the bass's times `bass`. So a chord with every note wins, a missing chord tone costs nothing, a note outside costs a lot, and a tension little. A rootless voicing (the 3, 7, 9 and 13 of a G7) is several chords; the bass decides which.

### Over time

`analyze` cuts the music in frames, one a beat (the meter's lower note: a quarter in 4/4, an eighth in 6/8; `frames: "half"` for half beats). Each frame gets a chord of the vocabulary and a key, the pair that explains the whole piece best: the Viterbi path over the 24 keys × the chords. Per frame it adds up:

- **the chord model**, with each note weighed by how long it sounds in the frame times its onset's metric weight (`Time.metricWeight`, 1 on the downbeat, half per level below) to the power `onset`: a note on a weak eighth is more often a passing tone. The bass is the lowest note that sounds half the frame or starts with it (else the lowest), weighed by its own metric weight to the power `bassOnset`;
- **the key**: Temperley's key profile (the default of `Key.detect`) on the same weights, times `key`.

When a chord starts, it pays for **how it fits the key**:

| The chord                                                                                                                                                                                                                     | Score        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| The tonic chord (I, Imaj7; i, im7, imMaj7)                                                                                                                                                                                    | `+tonic`     |
| Diatonic: its notes in the key's scale (minor: natural, harmonic or melodic)                                                                                                                                                  | 0            |
| An applied dominant (a major or dominant seventh chord a fifth above a major or minor triad of the key, not the tonic) or leading-tone chord (a diminished, diminished seventh or half-diminished chord a semitone below one) | `−applied`   |
| Borrowed: its notes in the parallel key (C minor's in C major)                                                                                                                                                                | `−borrowed`  |
| Anything else                                                                                                                                                                                                                 | `−chromatic` |

A chord change costs `change + changeOffBeat × (levels below the downbeat)`, so chords change more easily on strong beats; a key change costs `keyChange`. Everything counts per quarter note, so 6/8 in eighths and 4/4 in quarters weigh the same music the same.

Frames with the same chord in a row are one span, and so are keys. Spans start at the beat of the first note and tile the music to the end of the beat where the last note ends; a beat with no notes keeps the chord before.

### Bars

From `bars` (`{ start, meter }`, what `Chart.unroll` gives), a `chart` (its bars played once) or one `meter` from 0 (default "4/4"). After the last bar, bars of its meter go on. A first bar shorter than its meter, or than the bar after it, is a pickup: its beats are weighed as the end of a full bar of the next bar's meter.

### Spelling

The model works on pitch classes; the names come from the key found:

- a root in the key's scale is spelled as in the scale (minor: the natural minor, then the raised 7th and 6th);
- an applied chord is spelled from the chord it leads to: in C major, A7 (to Dm) and F#dim7 (to G);
- anything else with the key signature's accidentals: Bb7 in F major, A#7 in E major; with no accidentals (C major) C#, Eb, F#, Ab and Bb;
- keys as `Key.detect` spells their tonics (Db major, C# minor), or as written in the `key` option.

`match` has no key: it spells a root as one of its notes with that pitch class is written, else with the fewer accidentals (Db, Eb, F#, Ab, Bb).

## API

### `Harmony.analyze(events, options?)`

The chords and keys of some notes over time, as `{ chords, keys }`, spans `{ value, start, duration }` in quarter notes as fractions.

- `events`: `{ value, start, duration }`, with `value` a note name with octave or a MIDI number (other values are left out, and a name without an octave counts but is never the bass), positions as fractions, strings or any number (a played position from `BeatMap.toPosition`). Other fields are ignored.
- `meter`, `bars` or `chart`: the bars (above).
- `frames`: `"beat"` (default) or `"half"`.
- `key`: a fixed key, like `"F major"` or `"Eb minor"`: no key search; how chords fit it still counts.
- `vocabulary`: the chord types to choose from, a name of `Harmony.vocabularies` (`"sevenths"` by default) or chord type names (`["", "m", "7", "maj7"]`).
- `weights`: any of the weights below.

It returns `{ chords: [], keys: [] }` when there are no notes, an option isn't valid, or there would be more than 100,000 frames.

```js
Harmony.analyze(notes, { vocabulary: "triads" }).chords.map((c) => c.value); // => ["Dm", "G", "C"]
Harmony.analyze(notes, { key: "F major" }).keys; // => [{ value: "F major", start: [0, 1], duration: [12, 1] }]
```

### `Harmony.match(notes, options?)`

Every chord of a vocabulary, best first, `{ name, tonic, type, score }` (`score` is the log-probability per unit of weight: 0 or less, higher is better).

- `notes`: note names, MIDI numbers, or `{ value, weight?, duration? }`: a note counts by its `weight`, else its `duration`, else 1; a note of weight 0 is left out.
- `bass`: a note; by default the lowest note with an octave.
- `slash`: name a chord whose bass isn't its root as a slash chord (`"C/G"`). Default false.
- `limit`: the most chords to return.
- `vocabulary`, `weights`: as in `analyze` (only `outside`, `tension`, `bass` and `bassRoot` count here).

Equal scores go to the root nearer C going up, then to the vocabulary's order. It returns `[]` when there are no valid notes or an option isn't valid.

```js
Harmony.match(["C2", "E3", "Bb3", "D4", "A4"])[0].name; // => "C7"
Harmony.match(["G2", "C4", "E4", "G4"], { slash: true })[0].name; // => "C/G"
```

### `Harmony.vocabularies`

| Name                 | Chord types                                          |
| -------------------- | ---------------------------------------------------- |
| `triads`             | `""` (major), `m`, `dim`, `aug`                      |
| `sevenths` (default) | the triads and `7`, `maj7`, `m7`, `m7b5`, `dim7`     |
| `jazz`               | the sevenths and `sus4`, `7sus4`, `6`, `m6`, `mMaj7` |

More chord types make more chords that explain the same notes: sevenths beat triads on classical scores and on jazz charts, triads are better for pop songs whose labels seldom name the 7th the piano plays, and the jazz types help jazz and cost a little elsewhere.

### `Harmony.defaultWeights`

| Weight          | Default | What it is                                                                   |
| --------------- | ------- | ---------------------------------------------------------------------------- |
| `outside`       | 0.014   | The probability shared by the pitch classes outside a chord and its tensions |
| `tension`       | 0.02    | The probability shared by the chord's available tensions                     |
| `bass`          | 0.5     | How much the bass counts, against all the notes of a frame                   |
| `bassRoot`      | 0.6     | The probability that the bass is the root                                    |
| `bassOnset`     | 0.75    | The exponent of the bass note's metric weight                                |
| `onset`         | 0.3     | The exponent of each note's metric weight                                    |
| `key`           | 1.35    | How much the key profile counts, against the chords                          |
| `tonic`         | 0.75    | The bonus of the tonic chord                                                 |
| `applied`       | 0.14    | The cost of an applied dominant or leading-tone chord                        |
| `borrowed`      | 0.5     | The cost of a chord of the parallel key                                      |
| `chromatic`     | 2.25    | The cost of any other chord outside the key                                  |
| `change`        | 0.75    | The cost of a chord change                                                   |
| `changeOffBeat` | 0.25    | Its extra cost per level below the downbeat                                  |
| `keyChange`     | 8       | The cost of a key change                                                     |

They were tuned on half of a corpus of classical scores labelled by experts, and checked on the other half and on pop songs. Jazz played with rootless voicings over a walking bass wants other values (a larger `tension`, a smaller `chromatic`), which cost 3–4 points of root on classical and pop music; they'll become a documented set once they're checked on jazz played by people.

## How well it works

Time-weighted, as chord recognition is usually scored: **root** is the share of the time with the labelled root; **majmin** also major or minor where the label is one of them; **key** the local key's tonic and mode.

| Corpus                                                                                                           | Notes                               | Labels                                | Root  | majmin | Key   |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------- | ----- | ------ | ----- |
| Classical: Mozart sonatas, Beethoven quartets, Chopin mazurkas, Dvořák (95 movements, the half not used to tune) | scores                              | experts' chords and local keys        | 69.9% | 75.9%  | 82.3% |
| Pop: POP909 (909 songs)                                                                                          | piano arrangements played by people | an algorithm's chords; keys annotated | 90.6% | 89.5%  | 74.0% |
| Jazz charts played by a generated rhythm section (712 songs)                                                     | rootless voicings, walking bass     | the charts' chords                    | 40.4% | 36.9%  | 57.9% |

A common baseline, a Viterbi chord inference with 12 major keys and 8 chord kinds, on the same frames: 65.1% root on the classical scores, 88.4% on the pop songs and 15.9% on the jazz. Without the metric weights the classical root drops 2.5 points; without the chord-in-key scores majmin drops 3.2; with chord changes free the root drops 5.8 points and there are twice as many chords as labels.

Limits:

- **A walking bass under rootless voicings**: each beat is a frame, so a bass note that leaves the root can make another chord: with the bass walking D F A C | G B D F under Dm7 G7, the G7 voiced F A B E reads as Cmaj7, then Bm7b5. The same voicings over the roots are found. On the generated jazz above, the root is right 40% of the time.
- **Borrowed chords at the start**: the first key is chosen from the first chords, so C Eb Ab G7 C reads as Ab major until the G7, then C major (C, Eb and Ab are all diatonic in Ab). Once C major is heard, the same chords stay in it. Pass `key` when it is known.
- **A melody alone** names its chords badly: a jazz solo's notes are chord tones about half the time. That's harmonizing a melody, another task.
- **Relative keys**: on pop songs the key is the right signature 98% of the time but the right mode only 74%: C major and A minor share their notes, and the profile can't always tell them apart.
- **Drums** aren't notes: leave them out.

## Sources

- David Temperley, _Music and Probability_ (2007): the key profiles, counted from the excerpts of Kostka and Payne's _Tonal Harmony_, and the idea of scoring keys and structures by their probability.
- The tensions of each chord: `Chord.tensions`.
- Andrew J. Viterbi, "Error bounds for convolutional codes and an asymptotically optimum decoding algorithm" (1967): the best path through the frames.
