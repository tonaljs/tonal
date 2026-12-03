# @tonaljs/beat-map ![tonal](https://img.shields.io/badge/@tonaljs-beat_map-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/beat-map.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/beat-map)

> From musical time to seconds and back: beat maps from tempo changes or beats, quantize and groove

[`Time`](/packages/time) says where things are, in quarter notes. A beat map says when they're played, in seconds: a sorted list of positions and their times. It's plain data, so it comes from anywhere: tempo changes (a MIDI file, a score's tempo marks), the beats a beat tracker finds in a recording, or beats tapped by hand.

```js
import * as BeatMap from "@tonaljs/beat-map";

const map = BeatMap.fromTempos([
  { position: 0, qpm: 120 },
  { position: 8, qpm: 60 },
]);
BeatMap.toSeconds(map, 9); // => 5
BeatMap.toPosition(map, 5); // => 9
```

It computes times, it doesn't play them: a scheduling or audio library plays.

## Usage

Experimental: `@tonaljs/beat-map` is at 0.x and isn't part of `tonal` yet, so a minor version can change its API. Install it on its own:

```bash
npm i @tonaljs/beat-map
```

```js
import * as BeatMap from "@tonaljs/beat-map";
// or only the functions you use
import { fromTempos, toSeconds } from "@tonaljs/beat-map";
```

## Beat maps

A beat map is a list of `{ position, time }`, sorted, with both increasing: `position` in quarter notes from the start of the piece, as a `[n, d]` fraction, and `time` in seconds:

```js
[
  { position: [0, 1], time: 0.5 },
  { position: [1, 1], time: 1 },
  { position: [2, 1], time: 1.52 },
];
```

Between two entries time goes at a constant rate; before the first and after the last, at the rate of the nearest pair. So a tempo map, where each tempo holds until the next change, is a beat map with an entry at each change, and a recording is a beat map with an entry at each beat, which follows the player wherever they speed up or slow down.

A tempo is `qpm`, **quarter notes per minute**, as MIDI files and MusicXML's sound tempo count it, not beats per minute: a 6/8 at 60 dotted quarters a minute is `qpm: 90` (60 × 3/2), and a 2/2 at 60 halves is `qpm: 120`.

## API

### `BeatMap.fromTempos(changes)`

A beat map from tempo changes, `{ position, qpm }`. A tempo holds until the next change; the first also before it, and the last after it. Position 0 is played at 0 seconds:

```js
BeatMap.fromTempos([
  { position: 0, qpm: 120 },
  { position: 8, qpm: 60 },
]);
// => [
//   { position: [0, 1], time: 0 },
//   { position: [8, 1], time: 4 },
//   { position: [9, 1], time: 5 },
// ]
```

The map has one entry more, a quarter after the last change, so that `tempos` gives the changes back. Changes come in any order; a tempo that isn't a positive number is left out, and of two changes at the same position the last one is kept (as in a MIDI file).

### `BeatMap.fromBeats(times, options?)`

A beat map from the times of beats: the first time is the beat at `start` (default 0), and each one after it a `beat` later (default a quarter; `[3, 2]` for the dotted quarter of a 6/8):

```js
BeatMap.fromBeats([0.5, 1, 1.52, 2.01]);
// => [
//   { position: [0, 1], time: 0.5 },
//   { position: [1, 1], time: 1 },
//   { position: [2, 1], time: 1.52 },
//   { position: [3, 1], time: 2.01 },
// ]
```

A time that isn't a finite number, or doesn't come after the one before, is left out with its beat. For beats that aren't evenly spaced in the score (the meter changes), make the entries yourself: they're plain data.

### `BeatMap.toSeconds(map, position)`

The time a position is played at, in seconds, or `null` if the map has fewer than two entries. The position can be any number, not only an exact one, so a position from `toPosition` goes back:

```js
const map = BeatMap.fromTempos([{ position: 0, qpm: 120 }]);
BeatMap.toSeconds(map, [3, 2]); // => 0.75
```

### `BeatMap.toPosition(map, time)`

The position played at a time, in quarter notes. It's a number, not a fraction: what's played isn't on a grid (to place it on one, use `quantize`):

```js
const map = BeatMap.fromBeats([0.5, 1, 1.52, 2.01]);
BeatMap.toPosition(map, 1.26); // => 1.5
```

### `BeatMap.tempos(map)`

The tempo from each entry to the next, `{ position, qpm }`: the changes of `fromTempos` given back, or the tempo of each beat of a recording:

```js
BeatMap.tempos(BeatMap.fromBeats([0, 0.5, 1.5]));
// => [{ position: [0, 1], qpm: 120 }, { position: [1, 1], qpm: 60 }]
```

### `BeatMap.quantize(positions, options?)`

Played positions (numbers, as `toPosition` gives them) placed on a grid, each as `{ position, offset, division }`: the exact position, what was played beyond it in quarter notes (positive is late: the feel, kept), and the division chosen for its beat:

```js
// two eighths, a little late, then a triplet
BeatMap.quantize([0.0625, 0.5625, 1, 1.3125, 1.6875]);
// => [
//   { position: [0, 1], offset: 0.0625, division: 2 },
//   { position: [1, 2], offset: 0.0625, division: 2 },
//   { position: [1, 1], offset: 0, division: 3 },
//   { position: [4, 3], offset: -0.02083333333333326, division: 3 },
//   { position: [5, 3], offset: 0.02083333333333326, division: 3 },
// ]
```

It doesn't round to one fine grid: a grid of 12 a beat holds eighths and triplets, but puts swung eighths on triplets. It chooses a division for each beat, as a transcriber does, and every note of the beat takes it: the smallest of `divisions` that puts each note within `tolerance` of a step, without putting two notes on one step (unless they're played together, less than 1/32 of a beat apart). When none does, the one with the least largest distance. A beat whose notes are all on the grid of a candidate takes the smallest such candidate first, so positions already on a grid stay where they are. Different voices can need different divisions in one beat (sixteenths in one, triplets in another): quantize each voice on its own, `Map.groupBy` the notes by voice first.

Options:

- `divisions`: the steps a beat can have, `[1, 2, 3, 4]` by default. It doesn't know the style, so pass what the music can have: `[1, 2, 4]` for straight sixteenths, `[1, 3]` for a shuffle, `[1, 2, 3, 4, 6]` with sextuplets.
- `beat`: the beat's length in quarter notes, 1 by default (`[3, 2]` for the dotted quarter of a 6/8). Beats are counted from position 0.
- `tolerance`: the largest distance to a step, as a fraction of the step (0.2 by default: a tenth of a beat for an eighth).

The result has an entry for each position, in the same order, and `null` for a position that isn't a finite number.

On recorded jazz solos it puts 64% of the notes where the transcription has them, against 60% with straight divisions only and 34% with a grid of 12 a beat. The rest is mostly swing and playing behind the beat: what a feel template straightens.

## Groove

A groove template says how each step of a beat is played: `{ division, beat, offsets, velocities? }`, one offset per step in quarter notes (positive is late, as `quantize` gives them) and, optionally, one velocity factor per step. The offsets are against the beat, the beat map's time: a soloist who plays behind the beat has a positive offset on the downbeat too. Between two steps the offset goes in proportion, so a groove is a warp of time that keeps the order of the notes.

### `BeatMap.swing(ratio, options?)`

The groove of a swing ratio: the first eighth of each beat long and the second short, `ratio` to 1. A ratio of 2 is a triplet swing, and 1 is straight; the ratios measured in jazz are mostly well under 2. With `beat`, the length of the swung pair (`[1, 2]` for swung sixteenths):

```js
BeatMap.swing(2);
// => { division: 2, beat: [1, 1], offsets: [0, 0.16666666666666663] }
```

### `BeatMap.applyGroove(groove, position)`

Where a written position is played with a groove, a number in quarter notes:

```js
BeatMap.applyGroove(BeatMap.swing(2), [3, 2]); // => 1.6666666666666665
```

### `BeatMap.straighten(groove, played)`

The inverse: where a played position would be written without the groove. Straighten what was played before quantizing it, so a swung eighth isn't taken for a triplet:

```js
BeatMap.straighten(BeatMap.swing(2), 1.6666666666666665); // => 1.5
```

### `BeatMap.velocityAt(groove, position)`

The velocity factor of a position: its nearest step's, or 1 if the groove has no velocities.

### `BeatMap.grooveFrom(quantized, options?)`

The groove of a performance: the median offset of each step, from what `quantize` gives (`division`, 2 by default, and `beat`). Notes off its steps are left out, and a step with no notes takes the offset in proportion between its neighbours. With `velocities` (one per note), the median velocity of each step over the median of all:

```js
BeatMap.grooveFrom(BeatMap.quantize([0.0625, 0.5625, 1.03125, 1.59375]));
// => { division: 2, beat: [1, 1], offsets: [0.046875, 0.078125] }
```

It returns `null` if the groove would play a step after the next one, which happens with too few notes for that many steps.

On recorded jazz solos, a groove of 4 steps a beat taken from the first half of a solo predicts where the notes of the second half are played better than playing them as written (a median error 14% smaller) and than a constant delay (6% smaller). Straightening before quantizing helps less: two points more notes where the transcription has them.

## Recipes

Events (see [`Events`](/packages/events)) with their time and length in seconds:

```js
melody.map((e) => {
  const time = BeatMap.toSeconds(map, e.start);
  const end = BeatMap.toSeconds(map, Time.add(e.start, e.duration));
  return { ...e, time, seconds: end - time };
});
```

Played notes (times in seconds) as events in musical time, with the feel kept:

```js
const placed = BeatMap.quantize(notes.map((n) => BeatMap.toPosition(map, n.time)));
const events = notes.map((n, i) => ({
  value: n.value,
  start: placed[i].position,
  duration: [1, 4], // or quantize the ends too, or the time to the next note
  offset: placed[i].offset,
}));
```

Written events played with a groove, in seconds:

```js
const groove = BeatMap.swing(1.6);
melody.map((e) => {
  const played = BeatMap.applyGroove(groove, e.start);
  return {
    ...e,
    time: BeatMap.toSeconds(map, played),
    velocity: e.velocity * BeatMap.velocityAt(groove, e.start),
  };
});
```

A slower or faster performance of the same map, at a rate (2 is twice as fast):

```js
map.map((e) => ({ ...e, time: e.time / rate }));
```
