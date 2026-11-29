# @tonaljs/beat-map ![tonal](https://img.shields.io/badge/@tonaljs-beat_map-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/beat-map.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/beat-map)

> From musical time to seconds and back: a beat map of positions and their times, from tempo changes or beats

[`Time`](/packages/time) says where things are, in quarter notes. A beat map says when they're played, in seconds: a sorted list of positions and their times. It's plain data, so it comes from anywhere: tempo changes (a MIDI file, a score's tempo marks), the beats a beat tracker finds in a recording, or beats tapped by hand.

```js
import { BeatMap } from "tonal";

const map = BeatMap.fromTempos([
  { position: 0, qpm: 120 },
  { position: 8, qpm: 60 },
]);
BeatMap.toSeconds(map, 9); // => 5
BeatMap.toPosition(map, 5); // => 9
```

It computes times, it doesn't play them: a scheduling or audio library plays.

## Usage

ES6:

```js
import { BeatMap } from "tonal";
```

node:

```js
const { BeatMap } = require("tonal");
```

single module:

```js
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

The position played at a time, in quarter notes. It's a number, not a fraction: what's played isn't on a grid (to place it on one, quantize it):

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

## Recipes

Events (see [`Events`](/packages/events)) with their time and length in seconds:

```js
melody.map((e) => {
  const time = BeatMap.toSeconds(map, e.start);
  const end = BeatMap.toSeconds(map, Time.add(e.start, e.duration));
  return { ...e, time, seconds: end - time };
});
```

Played notes (times in seconds) placed in musical time:

```js
notes.map((n) => ({ ...n, position: BeatMap.toPosition(map, n.time) }));
```

A slower or faster performance of the same map, at a rate (2 is twice as fast):

```js
map.map((e) => ({ ...e, time: e.time / rate }));
```
