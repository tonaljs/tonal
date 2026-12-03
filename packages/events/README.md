# @tonaljs/events ![tonal](https://img.shields.io/badge/@tonaljs-events-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/events.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/events)

> Events in musical time: query, move, cut, join and place notes and chords played over a chart

An event is something played in time: a note of a melody, a chord, a drum hit. It's plain data, `{ value, start, duration }`, with the position and the length in quarter notes as exact fractions (see [`Time`](/packages/time)):

```js
import * as Events from "@tonaljs/events";
import { Chart } from "tonal";

const melody = [
  { value: "F4", start: [0, 1], duration: [1, 1] },
  { value: "A4", start: [1, 1], duration: [1, 1] },
  { value: "B4", start: [5, 2], duration: [3, 2] },
];
const chords = Chart.chords(Chart.parse("| Dm7 G7 |"));

Events.byChord(melody, chords).map((s) => [s.value, s.events.map((e) => e.value)]);
// => [["Dm7", ["F4", "A4"]], ["G7", ["B4"]]]
Events.soundingAt(melody, 3).map((e) => e.value); // => ["B4"]
```

This module doesn't make events, it works on the ones you have: from a reader (MIDI, MusicXML, ABC), from `Chart.chords`, or written by an app. It doesn't play them either: tonal computes, an audio or scheduling library plays.

## Usage

Experimental: `@tonaljs/events` is at 0.x and isn't part of `tonal` yet, so a minor version can change its API. Install it on its own:

```bash
npm i @tonaljs/events
```

```js
import * as Events from "@tonaljs/events";
// or only the functions you use
import { byChord, inRange, unroll } from "@tonaljs/events";
```

## Events

An event is `{ value, start, duration, … }`:

- `value` is what's played: a note name (`"C4"`), a chord symbol (`"Dm7"`), a MIDI number, anything. The functions here never read it, except `mergeTies` (to join the segments of one pitch).
- `start` is where it starts, in quarter notes from the start of the piece (`at` is a position inside a container, as a chord in its bar).
- `duration` is how long it lasts, in quarter notes. It can be 0: a grace note.

Any other field is kept by every function, so an event carries what it needs (`velocity`, `voice`, `chord`, `role`…). A few names are reserved, so that readers and apps agree:

| Field   | Value                                 | Meaning                                                    |
| ------- | ------------------------------------- | ---------------------------------------------------------- |
| `staff` | number, from 1                        | The staff of a score it's written on                       |
| `voice` | number, from 1                        | Its voice: a layer of notation, which can hold chords      |
| `tie`   | `"start"`, `"continue"` or `"stop"`   | A tied segment, before `mergeTies` joins it                |
| `grace` | `true`                                | A grace note (duration 0)                                  |
| `keyDuration` | fraction                        | How long the key was down, when a pedal held the note longer (`Events.sustain`) |

Positions and durations are returned as `[n, d]` fractions; inputs also take exact numbers (`1.5`) and strings (`"1/3"`). Events that aren't valid (no start, or a negative duration) are left out. Every function returns a new list and never changes the events it's given.

## Spans are half-open

An event that starts at 0 and lasts 2 quarters covers `[0, 2)`: at 2 it's over. A query for what's in a range takes what **starts** in it, so two ranges next to each other never give the same event twice, and a list cut in ranges is the list again:

```js
const events = [
  { value: "C4", start: [0, 1], duration: [2, 1] },
  { value: "E4", start: [2, 1], duration: [2, 1] },
];
Events.inRange(events, 0, 2).map((e) => e.value); // => ["C4"]
Events.inRange(events, 1, 4).map((e) => e.value); // => ["E4"]
Events.soundingAt(events, [3, 2]).map((e) => e.value); // => ["C4"]
Events.soundingAt(events, 2).map((e) => e.value); // => ["E4"]
```

A grace note (duration 0) is found by `inRange` at its start, and never sounds.

## API

### `Events.end(event)`

Where an event ends, its start plus its duration, or `null` if the event isn't valid:

```js
Events.end({ value: "C4", start: [1, 1], duration: [1, 2] }); // => [3, 2]
```

### `Events.sort(events)`

The events sorted by start. Events that start together keep their order.

### `Events.inRange(events, start, end)`

The events that start in `[start, end)`.

### `Events.soundingAt(events, position)`

The events sounding at a position: they started there or before, and end after it.

### `Events.shift(events, amount)`

Every start moved by an amount of quarter notes (negative moves them earlier):

```js
Events.shift([{ value: "C4", start: [0, 1], duration: [1, 1] }], [3, 2]);
// => [{ value: "C4", start: [3, 2], duration: [1, 1] }]
```

### `Events.slice(events, start, end)`

The events that start in a range, moved so the range starts at 0, and cut where it ends:

```js
const events = [
  { value: "C4", start: [0, 1], duration: [4, 1] },
  { value: "E4", start: [4, 1], duration: [4, 1] },
];
Events.slice(events, 4, 6);
// => [{ value: "E4", start: [0, 1], duration: [2, 1] }]
```

### `Events.merge(...lists)`

Several lists (voices, tracks) as one, sorted by start. Events that start together keep the order of the lists:

```js
const melody = [{ value: "E4", start: [0, 1], duration: [2, 1] }];
const bass = [
  { value: "C3", start: [0, 1], duration: [1, 1] },
  { value: "G2", start: [1, 1], duration: [1, 1] },
];
Events.merge(melody, bass).map((e) => e.value); // => ["E4", "C3", "G2"]
```

To split a list by a field, use `Map.groupBy(events, (e) => e.voice)` (or `Object.groupBy`).

### `Events.mergeTies(events)`

Tied segments joined into one event. A segment with `tie: "start"` or `"continue"` is joined to the next event of the same `value` that starts where it ends and has `tie: "continue"` or `"stop"`. The joined event has the first segment's fields and no `tie`. A tie with no partner (the next note is another pitch, or there's a gap) stays as written:

```js
Events.mergeTies([
  { value: "C4", start: [3, 1], duration: [1, 1], tie: "start" },
  { value: "C4", start: [4, 1], duration: [2, 1], tie: "stop" },
  { value: "D4", start: [6, 1], duration: [2, 1] },
]);
// => [
//   { value: "C4", start: [3, 1], duration: [3, 1] },
//   { value: "D4", start: [6, 1], duration: [2, 1] },
// ]
```

### `Events.sustain(events, pedals)`

The events held by a sustain pedal, as a piano holds them: an event released while the pedal is down lasts until the pedal is up, or until the same `value` starts again (a key played again strikes its string again), whichever comes first. The pedal is a list of `{ start, duration }` spans, when it's down. An event released with the pedal up is unchanged, and none is shortened. The events whose duration changed keep the one they had as `keyDuration`:

```js
const notes = [
  { value: 48, start: [0, 1], duration: [1, 2] },
  { value: 55, start: [1, 1], duration: [1, 2] },
  { value: 48, start: [3, 1], duration: [1, 1] },
];
Events.sustain(notes, [{ start: [0, 1], duration: [4, 1] }]);
// => [
//   { value: 48, start: [0, 1], duration: [3, 1], keyDuration: [1, 2] },
//   { value: 55, start: [1, 1], duration: [3, 1], keyDuration: [1, 2] },
//   { value: 48, start: [3, 1], duration: [1, 1] },
// ]
```

The rules, so the result can be predicted:

- Spans are half-open: an event released where the pedal goes down is held, and one released where it goes up isn't. Spans that touch or overlap are one pedal (a pedal released and pressed again at the same instant doesn't lift the dampers).
- Values are compared as they are: `"C#4"` and `"Db4"` are two notes. Use MIDI numbers, or one spelling.
- One pedal holds all the events given: for several instruments (MIDI channels), call it for each with its own pedal. [`MidiFile.events(file, { sustain: true })`](/integrations/midi-file) does that for a MIDI file.
- Half-pedalling isn't modelled: the pedal is down or up. Neither is the sostenuto pedal (which holds only the notes down when it's pressed).

In recorded piano, what sounds is the pedalled duration: on 1,000 performances aligned with their scores, the pitch classes sounding three quarters into each beat include 72% of the score's pitch classes of that beat with the pedal, against 40% with the key durations (and 82% of what sounds is in the score, against 76%).

### `Events.byChord(events, chords)`

The events grouped by the chord they're played over: one span per chord, the chord with its own fields (`value`, `start`, `duration`, `bar`) and `events`, those that start while it plays, each with `at`, where it starts from the chord's start. The chords come from `Chart.chords`, or any list with a `start` and a `duration`:

```js
const chords = Chart.chords(Chart.parse("| Dm7 G7 |"));
const melody = [
  { value: "F4", start: [0, 1], duration: [1, 1] },
  { value: "B4", start: [5, 2], duration: [1, 2] },
];
Events.byChord(melody, chords).map((s) => [
  s.value,
  s.events.map((e) => [e.value, e.at]),
]);
// => [["Dm7", [["F4", [0, 1]]]], ["G7", [["B4", [1, 2]]]]]
```

With `Chord.degreeOf` (or `Chord.fitNote` to move a line to another chord) it says what each note is over its chord.

### `Events.unroll(events, chart, options?)`

Events written over a chart's bars, played on its form: repeats, endings, D.C. and choruses, as [`Chart.unroll`](/packages/chart) plays the bars. The events are written once, with `start` counted through the written bars one after another (bar 2 of a 4/4 chart starts at 4). Each played bar gets the events that start in its written bar, moved to where it's played, with `bar`, its index in the played form. With the chords of `Chart.chords` (same options), they're a lead sheet in played time:

```js
const chart = Chart.parse("|: C | G :|");
const melody = [
  { value: "E4", start: [0, 1], duration: [4, 1] },
  { value: "D4", start: [4, 1], duration: [4, 1] },
];
Events.unroll(melody, chart).map((e) => [e.value, e.start, e.bar]);
// => [["E4", [0, 1], 0], ["D4", [4, 1], 1], ["E4", [8, 1], 2], ["D4", [12, 1], 3]]
```

`bar` replaces a `bar` field the events had (a bar number from a score, say). An event that lasts past its bar keeps its duration, and a bar lasts what its meter says. A lead sheet needs no type of its own: it's a chart and a list of events.

## Recipes

Transpose a melody (the chart has `Chart.transpose`):

```js
melody.map((e) => ({ ...e, value: Note.transpose(e.value, "3M") }));
```

Stretch a list in time (twice as slow):

```js
melody.map((e) => ({
  ...e,
  start: Time.mul(e.start, 2),
  duration: Time.mul(e.duration, 2),
}));
```

Seconds, at a fixed tempo: `Time.toNumber(event.start) * 60 / bpm`.
