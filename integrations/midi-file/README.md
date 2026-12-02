# @tonaljs/midi-file ![tonal](https://img.shields.io/badge/@tonaljs-midi_file-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/midi-file.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/midi-file)

> Read MIDI files: every event of their tracks, and their notes, tempo, bars and keys as tonal events, a beat map and a chart

A MIDI file (a Standard MIDI File, `.mid`) holds tracks of events in ticks. This integration reads them as they're written, then gives what tonal works with: the notes as [events](/packages/events), the tempo as a [beat map](/packages/beat-map), the time signatures as a [chart](/packages/chart) without chords, and the key signatures.

```js
import * as MidiFile from "@tonaljs/midi-file";
import * as BeatMap from "@tonaljs/beat-map";

const file = MidiFile.read(readFileSync("song.mid")); // or the bytes of a fetch
const notes = MidiFile.events(file);
// => [{ value: 60, start: [0, 1], duration: [1, 1], velocity: 90, channel: 0, track: 1 }, …]
const map = MidiFile.beatMap(file);
BeatMap.toSeconds(map, notes[2].start); // => 6
MidiFile.chart(file).bars.map((b) => b.meter); // => ["4/4", "4/4", "3/4"]
MidiFile.keys(file); // => [{ value: "Eb major", start: [0, 1], sharps: -3, minor: false }]
```

It's an integration: not part of `tonal`, install it with `npm i @tonaljs/midi-file` (and `@tonaljs/events` and `@tonaljs/beat-map` to work with what it returns). It reads files; it doesn't play them.

Experimental: it's at 0.x, like `@tonaljs/events` and `@tonaljs/beat-map`, so a minor version can change its API.

## Files in the wild

Files from the internet are often damaged, and the reader never throws: it keeps what it can read and says what it couldn't in `errors`.

- A truncated track, or tracks missing: what was read is kept. A track that couldn't be read to its end ends at its last event: the time before the bytes that couldn't be read is left out, since a delta read from damaged bytes can be anything.
- Running status, also after a meta or system exclusive event: the standard says those cancel it, but some files go on with it (29 of the 35 files of a large collection that seemed damaged read whole this way).
- A note-on with no note-off ends where its track ends, marked `unclosed: true`; a note-off with no note sounding is left out.
- A pitch played again while it's sounding (half the files of a large collection have one) is the `pairing` option: `"stack"` (the default) keeps both notes and each note-off ends the earliest; `"retrigger"` ends the sounding note at the new note-on.
- Time signatures and key signatures are often wrong (a default 4/4 or C major) or missing: the values are what the file says, not an analysis.
- A time signature a few ticks off a bar line would leave a bar no time signature can write: it moves to the nearest bar line (not past the next time signature), and the chart's `problems` say how far. The notes keep their positions; near it, the bar lines are off by that much, so `Chart.barAt` and the metric weight of a place in its bar are too. In a collection of 178,000 files, 1.7% have one; 93% of the moves are a sixteenth or less, and 0.12% of the files have a larger one (up to almost a bar): an app that needs exact bars can check `problems` and leave those out.
- The bars end with the last note: a track without notes can say it ends days later. A chart has at most 100,000 bars, as many as `Chart.unroll` plays.
- Music shifted from the start of the file (by a constant, as some datasets are): pass `origin`, the tick of position 0.

## API

### `MidiFile.read(bytes)`

The file as written: `{ format, ppq, smpte?, tracks, errors }`, each track `{ name, events, end }` with its events in ticks. Every event is kept, with its type: `noteOn`, `noteOff`, `polyAftertouch`, `controlChange`, `programChange`, `channelAftertouch`, `pitchBend` (with `channel`, from 0 to 15); `setTempo`, `timeSignature`, `keySignature`, the text events (`text`, `trackName`, `lyric`, `marker`…), `endOfTrack`, and `meta` or `sysex` with their bytes for the rest. A note-on with velocity 0 stays a note-on, as written. A file that counts time in frames has `ppq: 0` and `smpte`.

```js
const file = MidiFile.read(readFileSync("song.mid"));
file.ppq; // => 480
file.tracks.map((t) => t.name); // => ["Tempo", "Piano"]
file.tracks[1].events[2]; // => { tick: 0, type: "noteOn", channel: 0, note: 60, velocity: 90 }
```

### `MidiFile.notes(file, options?)`

Each note-on with its note-off, in ticks: `{ tick, ticks, note, velocity, channel, track }`, sorted by tick and note. Option: `pairing`.

### `MidiFile.events(file, options?)`

The notes as tonal events, in quarter notes from `origin`: `{ value, start, duration, velocity, channel, track }`, with the MIDI note number as `value`. Drums are channel 9. Options: `pairing` and `origin`.

The value is a number because a MIDI file doesn't say how a note is spelled: use `Note.fromMidi` for names, or spell them in their key. To split the notes by voice, `Map.groupBy(events, (e) => `${e.track}:${e.channel}`)`.

### `MidiFile.beatMap(file, options?)`

The tempo events as a beat map: an entry at each tempo change and one a quarter note after the last, with times in seconds from the start of the file. The tempo is 120 quarter notes a minute before the first tempo event, as MIDI says. With `origin`, positions count from that tick and times stay the file's.

```js
const map = MidiFile.beatMap(file);
// => [{ position: [0, 1], time: 0 }, { position: [4, 1], time: 2 }, { position: [5, 1], time: 3 }]
BeatMap.tempos(map).map((t) => t.qpm); // => [120, 60]
```

### `MidiFile.chart(file, options?)`

The bars, from the time signature events, as a chart without chords: 4/4 before the first one, and bars until the end of the bar where the last note ends. A time signature that changes in the middle of a bar makes that bar shorter; one that would leave a bar no time signature can write moves to the nearest bar line. With `origin`, the first bar starts at that tick. The chart's `problems` say what was moved or cut. With the events, `Events.byChord` and `Chart.barAt` work as on any chart, once it has chords.

### `MidiFile.keys(file, options?)`

The key signatures, as events from the tick they're set: `{ value, start, sharps, minor }`, with the key as `value` (`"Eb major"`, `"C minor"`).
