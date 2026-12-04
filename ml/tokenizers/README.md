# @tonaljs/tokenizers ![tonal](https://img.shields.io/badge/@tonaljs-tokenizers-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/tokenizers.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/tokenizers)

> Tokens for symbolic music models from tonal events, and back: REMI (MidiTok's), arrival-time tokens and compound notes

A model of symbolic music reads and writes tokens: ids of a vocabulary, one or a few for each note, bar or tempo. Python models were trained on the tokens of a library, and to run them, or train new ones, in JavaScript, the tokens must be the same. This package makes them from tonal [events](/packages/events) (`{ value, start, duration, … }` in quarter notes, what [`MidiFile.events`](/integrations/midi-file) gives) and turns them back into events:

- `Remi`: REMI, the tokens of [MidiTok](https://github.com/Natooz/MidiTok)'s REMI tokenizer, from its tokenizer file (`tokenizer.json`), for models trained with MidiTok 3.0 or 3.1 (such as Text2midi).
- `Anticipation`: the arrival-time tokens of the [Anticipatory Music Transformer](https://github.com/jthickstun/anticipation): three ids a note, in seconds.
- `CompoundNote`: one token a note, `[delta, pitch, duration, velocity]`, in steps of 1/48 of a second, for small models of a performance (a piano).

```js
import * as MidiFile from "@tonaljs/midi-file";
import { Remi } from "@tonaljs/tokenizers";

const tokenizer = Remi.fromMidiTok(readFileSync("tokenizer.json", "utf8"));
const file = MidiFile.read(readFileSync("song.mid"));
const tokens = Remi.encode(tokenizer, MidiFile.events(file), {
  chart: MidiFile.chart(file),
  beatMap: MidiFile.beatMap(file),
});
// => [["Bar_None", "TimeSig_4/4", "Position_0", "Pitch_60", "Velocity_91", "Duration_1.0.8", …], …]
const ids = tokens.map((sequence) => Remi.ids(tokenizer, sequence));

// a model's output back to a MIDI file
const { notes, meters, tempos } = Remi.decode(tokenizer, generated);
writeFileSync("generated.mid", MidiFile.write(MidiFile.fromEvents(notes)));
```

It's an ML package: not part of `tonal`, install it with `npm i @tonaljs/tokenizers`. It's pure and has no dependencies besides tonal's time packages: no model runtime, no weights. Experimental: it's at 0.x, so a minor version can change its API.

| tokenizer      | a note is                                           | time                                          | keeps                                                    |
| -------------- | --------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------- |
| `Remi`         | `Pitch`, `Velocity`, `Duration` (and `Program`)     | bars and positions on a grid of the beat      | meters, tempos, programs, drums                          |
| `Anticipation` | three ids: onset, duration, instrument and pitch    | seconds, steps of 10 ms                       | programs, drums; not velocity                            |
| `CompoundNote` | one row: delta, pitch, duration, velocity           | seconds, steps of 1/48 s                      | velocity; not programs                                   |

## Remi

### `Remi.fromMidiTok(text: string) => RemiTokenizer`

A tokenizer from the text of a MidiTok tokenizer file (what `tokenizer.save(path)` writes), with its config, its version and the vocabulary (a token's index is its id). It takes the text, not parsed JSON: the order of the keys of `time_signature_range` decides the vocabulary, and `JSON.parse` sorts keys that are integers.

The vocabulary is the one of the MidiTok version that wrote the file (`miditok_version`): before 3.1 the pitch ranges leave out their end, so the ids of a 3.0 tokenizer differ from 3.1's, and a model trained with 3.0 needs 3.0's ids.

```js
const tokenizer = Remi.fromMidiTok(text);
tokenizer.vocab.slice(0, 6);
// => ["PAD_None", "BOS_None", "EOS_None", "MASK_None", "Bar_None", "Pitch_21"]
```

What it supports: the pitch range, beat resolutions, velocities, durations, time signatures, tempos (also on a log scale), rests, programs (in one stream or a sequence each), drums (`PitchDrum`), duplicated notes removed, `Bar_End`, trailing bars and numbered bars. What it doesn't (a file with any of them gives an empty tokenizer, `{ empty: true, vocab: [], problems: ["unsupported: use_chords"] }`): another tokenization than REMI, a trained BPE model, chords, sustain pedals, pitch bends, control changes, pitch intervals, key signatures, program changes and attribute controls.

### `Remi.config(options?: object) => RemiTokenizer` and `Remi.toMidiTok(tokenizer) => string`

A tokenizer from MidiTok's options (its names, in snake case), with MidiTok 3.1's defaults for the rest, and the text of the file MidiTok reads (`miditok.REMI(params="tokenizer.json")`), so a tokenizer made here trains a model in Python. `time_signature_range` is a list of `[denominator, numerators]`.

```js
const tokenizer = Remi.config({ use_programs: true, use_tempos: true });
tokenizer.vocab.length; // => 518
writeFileSync("tokenizer.json", Remi.toMidiTok(tokenizer));
```

### `Remi.encode(tokenizer, notes, options?) => string[][]`

The tokens of notes, as MidiTok gives them for a file with these notes, meters and tempos:

- Notes: `{ value, start, duration, velocity?, program?, channel?, track? }`, a MIDI number as `value`, positions in quarter notes. Velocity 100, program 0, channel 0 and track 0 by default; drums are channel 9; `unclosed` notes are left out (MidiTok's reader drops them).
- Options: `meters` (`[{ value: "3/4", start }]`, as `decode` gives them) or `chart` (its played bars, `MidiFile.chart(file)`), and `beatMap` (its tempos, `MidiFile.beatMap(file)`). Without them, 4/4 and MidiTok's default tempo.
- A list of sequences: one when the config puts every program in one stream, else one for each track, channel and program, in that order (MidiTok's tracks).
- MidiTok's rules: positions rounded to the tokenizer's grid (half up), a meter that changes in the middle of a bar moved to the next bar line, meters out of the vocabulary left out, notes out of the pitch range left out, velocities, durations and tempos to the nearest value of the vocabulary.

### `Remi.decode(tokenizer, tokens) => { notes, meters, tempos }`

The notes, meters and tempos of tokens (a sequence or a list of them), as MidiTok decodes them: positions in quarter notes on the tokenizer's grid, the meters and tempos of the first sequence. A pitch needs its velocity and duration after it; what doesn't follow the grammar is skipped. Without programs every note is program 0. Drums are channel 9 and each program or sequence its own `track`, so `MidiFile.fromEvents` writes a track for each instrument. As MidiTok, only `Bar_None` moves to the next bar (numbered bars don't).

```js
Remi.decode(tokenizer, ["Bar_None", "TimeSig_4/4", "Position_4", "Pitch_60", "Velocity_91", "Duration_1.0.8"]).notes;
// => [{ value: 60, start: [1, 2], duration: [1, 1], velocity: 91, program: 0, channel: 0, track: 0 }]
```

### `Remi.ids(tokenizer, tokens) => number[]` and `Remi.tokens(tokenizer, ids) => string[]`

Tokens to ids and back, through the vocabulary; an unknown token or id is left out.

```js
Remi.ids(tokenizer, ["Bar_None", "Pitch_60"]); // => [4, 44]
Remi.tokens(tokenizer, [4, 44]); // => ["Bar_None", "Pitch_60"]
```

### How close to MidiTok

Measured on 1,079 files of the Lakh MIDI dataset (every 16th of Lakh clean), with three configs: MidiTok's defaults, Text2midi's (programs in one stream, tempos, 3.0.x) and one with rests and tempos on a log scale. Tokens come from `MidiFile.events`, `MidiFile.beatMap` and the file's time signature events as `meters`.

| | MidiTok 3.1.1 | MidiTok 3.0.3 |
|---|---|---|
| vocabulary | equal (357, 526, 348 tokens) | equal (282, 524, 346 tokens) |
| the notes of each position | 1,064 of 1,065 files | 1,011 of 1,070 files |
| tokens equal | 1,064 of 1,065 with rests; see below | 1,011 of 1,070 (992 with Text2midi's) |
| MidiTok's tokens decoded | equal on all | equal on all |
| `encode(decode(tokens))` | equal on all | equal on all |

The known differences:

- **The order of notes that start together.** `encode` keeps the order it's given, and `MidiFile.events` sorts them by pitch, as MidiTok 3.0 does; MidiTok 3.1 keeps the file's order (and sorts by pitch when it merges tracks or removes duplicated notes), so tokens are equal only as sets of notes at each position on 3.1. A model doesn't care much, but the ids aren't the same.
- **Meters from a chart.** A chart makes a bar shorter where the meter changes in the middle of a bar; MidiTok moves the change to the next bar. With `chart: MidiFile.chart(file)`, 4 of the 1,065 files differ; with the file's time signature events as `meters`, none.
- **Programs.** A note's program is the last program change of its channel in its track (as `MidiFile.events` reads it), as MidiTok reads it.
- **Drums in decode.** Without programs, MidiTok decodes `PitchDrum` tokens as pitches of a track that isn't drums; `decode` gives them channel 9.
- **MidiTok 3.0.3** reads some files differently from 3.1 (59 of 1,070 differ in their notes), which tonal's events, read as 3.1 does, don't reproduce.

To get MidiTok's tokens for a file whose meter changes in the middle of a bar, give its time signature events:

```js
const meters = file.tracks
  .flatMap((track) => track.events.filter((e) => e.type === "timeSignature"))
  .sort((a, b) => a.tick - b.tick)
  .map((e) => ({ value: `${e.numerator}/${e.denominator}`, start: [e.tick, file.ppq] }));
Remi.encode(tokenizer, MidiFile.events(file), { meters, beatMap: MidiFile.beatMap(file) });
```

## Anticipation

### `Anticipation.encode(notes, options?) => number[]`

Three ids a note: the onset in steps of 10 ms, the duration in steps of 10 ms (at most 999; 25 for a note with `unclosed`) and `128 × instrument + pitch`, the instrument being the note's `program` and 128 for drums (channel 9). Velocity isn't kept. Seconds come from `beatMap` (default 120 quarter notes a minute) and are rounded half to even, as the reference does. The notes keep the order given.

Only these triples: the model's windows of 100 seconds, the anticipated controls and the separators are the model's to add. An onset from 100 seconds overflows into the duration ids, as in the reference before its windows.

```js
Anticipation.encode([{ value: 60, start: 1, duration: 1, program: 0 }]);
// => [50, 10050, 11060]
```

### `Anticipation.decode(ids, options?) => notes`

The notes of triples, with positions in quarter notes through `beatMap` and the seconds as `time` and `timeDuration`. Anticipated controls decode as notes too; separators, rests and what isn't a triple are skipped. `Anticipation.VOCAB` has the offsets and the special ids.

```js
Anticipation.decode([50, 10050, 11060]);
// => [{ value: 60, start: 1, duration: 1, program: 0, channel: 0, time: 0.5, timeDuration: 0.5 }]
```

On the same 1,062 files, `Anticipation.encode(MidiFile.events(file), { beatMap })` gives the reference's notes on 662 files: 1.1% of the notes have an onset or duration 10 ms off, from seconds computed exactly from the beat map (the reference sums floating point seconds message by message), and on 16 more files the instrument differs, read in the note's track where the reference reads program changes across tracks. Decoding gives the reference's notes on every file under 100 seconds.

## CompoundNote

### `CompoundNote.encode(notes, options?) => number[][]` and `CompoundNote.decode(rows, options?) => notes`

One row a note, `[delta, pitch, duration, velocity]`, each an index of its vocabulary (`CompoundNote.VOCAB`): onsets and ends in seconds from `beatMap` (default 120 a minute), in steps of 1/48 of a second, rounded; notes sorted by onset step, then pitch; `delta` the bin nearest the steps from the previous onset (0 for the first), `duration` the bin nearest its steps (at least one), `velocity` in 16 bins of 8. Options change the steps a second and the bins. For a piano, hold the notes with the pedal first: `MidiFile.events(file, { sustain: true })`.

```js
CompoundNote.encode([
  { value: 60, start: 0, duration: 1, velocity: 80 },
  { value: 64, start: 1, duration: 1, velocity: 80 },
]);
// => [[0, 60, 23, 10], [24, 64, 23, 10]]
CompoundNote.decode([[0, 60, 23, 10], [24, 64, 23, 10]]).map((n) => [n.value, n.start, n.duration, n.velocity]);
// => [[60, 0, 1, 84], [64, 1, 1, 84]]
```

On the 177 pieces of MAESTRO's test split, the rows are those of the piano model's data on 99.98% of the notes; the rest are notes at the end of pieces whose pedal is never released, which `MidiFile.events` holds until the end of the file.
