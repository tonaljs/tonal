# @tonaljs/midi-file ![tonal](https://img.shields.io/badge/@tonaljs-midi_file-yellow.svg?style=flat-square) [![npm version](https://img.shields.io/npm/v/@tonaljs/midi-file.svg?style=flat-square)](https://www.npmjs.com/package/@tonaljs/midi-file)

> Read and write MIDI files: every event of their tracks, and their notes, tempo, bars and keys as tonal events, a beat map and a chart

A MIDI file (a Standard MIDI File, `.mid`) holds tracks of events in ticks. This integration reads them as they're written, then gives what tonal works with: the notes as [events](/packages/events), the tempo as a [beat map](/packages/beat-map), the time signatures as a [chart](/packages/chart) without chords, and the key signatures. It writes them too: tonal events, with a beat map, a chart and keys, to a file.

```js
import * as MidiFile from "@tonaljs/midi-file";
import * as BeatMap from "@tonaljs/beat-map";

const file = MidiFile.read(readFileSync("song.mid")); // or the bytes of a fetch
const notes = MidiFile.events(file);
// => [{ value: 60, start: [0, 1], duration: [1, 1], velocity: 90, channel: 0, track: 1, program: 0 }, …]
const map = MidiFile.beatMap(file);
BeatMap.toSeconds(map, notes[2].start); // => 6
MidiFile.chart(file).bars.map((b) => b.meter); // => ["4/4", "4/4", "3/4"]
MidiFile.keys(file); // => [{ value: "Eb major", start: [0, 1], sharps: -3, minor: false }]

// and back to a file
const bytes = MidiFile.write(MidiFile.fromEvents(notes, { beatMap: map }));
writeFileSync("copy.mid", bytes);
```

It's an integration: not part of `tonal`, install it with `npm i @tonaljs/midi-file` (and `@tonaljs/events` and `@tonaljs/beat-map` to work with what it returns). It reads and writes files; it doesn't play them.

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

Each note-on with its note-off, in ticks: `{ tick, ticks, note, velocity, channel, track, program }`, sorted by tick and note. `program` is the instrument of the note's channel when it starts: the last program change of that channel in its track (0 before any). Option: `pairing`.

### `MidiFile.events(file, options?)`

The notes as tonal events, in quarter notes from `origin`: `{ value, start, duration, velocity, channel, track, program }`, with the MIDI note number as `value`. Drums are channel 9. Options: `pairing`, `origin` and `sustain`.

A note's duration is how long its key was down. With `{ sustain: true }`, the sustain pedal of its channel holds it, as [`Events.sustain`](/packages/events) does with the spans of `MidiFile.pedals`: a note released while the pedal is down lasts until the pedal is up or its key is played again, and keeps its key's duration as `keyDuration`. Recorded piano (a keyboard, a transcription) needs it for what sounds: in a collection of 1,276 piano performances, two thirds of the notes are held longer, by a median of half a quarter note.

```js
const notes = MidiFile.events(file, { sustain: true });
notes[0]; // => { value: 48, start: [0, 1], duration: [4, 1], velocity: 80, channel: 0, track: 0, program: 0, keyDuration: [1, 2] }
```

The value is a number because a MIDI file doesn't say how a note is spelled: use `Note.fromMidi` for names, or spell them in their key. To split the notes by voice, `Map.groupBy(events, (e) => `${e.track}:${e.channel}`)`.

### `MidiFile.pedals(file, options?)`

When the sustain pedal (controller 64) of each channel is down, from its events in any track: `{ start, duration, channel }` spans in quarter notes from `origin`, sorted by start. The pedal is down from a value of `threshold` (64, as MIDI says) and up below it. A pedal never released lasts until the end of the file. For another threshold, hold the notes of each channel with `Events.sustain`:

```js
MidiFile.pedals(file); // => [{ start: [0, 1], duration: [4, 1], channel: 0 }]
const pedals = MidiFile.pedals(file, { threshold: 40 });
const held = Events.sustain(
  notes.filter((n) => n.channel === 0),
  pedals.filter((p) => p.channel === 0),
);
```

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

### `MidiFile.write(file)`

The bytes of a file: the shape `read` returns (or `fromEvents` makes), so `read(write(file))` gives the same tracks and events back. Each track is written with its events sorted by tick (keeping their order at the same tick), a track name event first when it has a `name` and no track name event, and one end of track event at its `end` or its last event, whichever is later. Running status isn't used, so the bytes can differ from the file read, but not the events. A value out of the range MIDI writes is clamped to it, and a time between two events longer than a delta can say (77 hours at 480 a quarter note and 120 a minute, only in damaged files) is split with empty text events; text is written a byte per character, as `read` reads it, or in UTF-8 if it has a character past 255. It returns empty bytes for something that isn't a file.

To change a file, read it, change its events and write it:

```js
const file = MidiFile.read(readFileSync("song.mid"));
const piano = file.tracks[1];
piano.events = piano.events.filter((e) => e.type !== "controlChange" || e.controller !== 64); // no pedal
writeFileSync("no-pedal.mid", MidiFile.write(file));
```

### `MidiFile.fromEvents(events, options?)`

A file from tonal events, ready for `write`. Each event is a note, `{ value, start, duration, velocity?, channel?, track? }`, with a MIDI number or a note name with octave as `value` and positions in quarter notes (as `events` gives them back). Options:

- `ppq`: ticks a quarter note, default 480.
- `beatMap`: the tempo, a tempo event where each tempo of the map starts.
- `chart`: the time signatures of the chart's played bars, where the meter changes.
- `keys`: key signatures, `[{ value: "Eb major", start: 0 }]`.
- `format`: 0 writes one track, 1 a track per `track` value. Default 0 when every event is on track 0, 1 otherwise.

```js
import * as BeatMap from "@tonaljs/beat-map";
import * as Chart from "@tonaljs/chart";

const melody = [
  { value: "C4", start: 0, duration: 1 },
  { value: "E4", start: [3, 2], duration: [1, 2], velocity: 80 },
];
const file = MidiFile.fromEvents(melody, {
  beatMap: BeatMap.fromTempos([{ position: 0, qpm: 90 }]),
  chart: Chart.parse("| C | G7 |"),
  keys: [{ value: "C major", start: 0 }],
});
file.errors; // => []
writeFileSync("melody.mid", MidiFile.write(file));
```

The rules, so you can predict the file:

- **Ticks**: a position becomes `ppq` ticks a quarter note. A position off that grid (a seventh of a quarter, or a position from seconds) moves to the nearest tick: the start and the end of a note are rounded, so notes that touch still touch, and a note that isn't of length 0 lasts at least a tick. 480 holds triplets and quintuplets down to sixteenths and thirty-seconds.
- **Tracks**: an event's `track` is the index of the track it's written to, so the notes of a file read go back to their tracks. Tempo, time and key signatures go on track 0. Every track ends with the last note, or the chart's last bar if later.
- **At one tick**: the tempo, time and key signatures first, then the notes that end, the notes that start, and the notes of length 0.
- **Overlapping notes** of one pitch, channel and track are written as they are. MIDI can't say which note-off ends which note: `events` pairs each with the earliest note sounding, so notes that end in the order they start come back the same.
- **Tempo**: the file plays position 0 at 0 seconds, so a beat map that plays it later is shifted; the first tempo holds from position 0; a tempo is written in microseconds a quarter note, rounded.
- **Instruments**: a note's `program` (0 to 127) writes a program change before it when its track and channel have another program (0 before any), so the events of a file read keep their instruments. A channel plays one program at a time: notes of one channel and track that start together with different programs all play the last one.
- **Defaults**: velocity 100 (from 1 to 127), channel 0 (drums are 9), track 0; no `program`: the channel's.
- **Never throws**: what it leaves out (a value that isn't a note, an invalid start or duration, a channel that isn't 0 to 15, a program that isn't 0 to 127, a meter or a key MIDI can't write) and what it moves to a tick is said in `errors`, counted: `["2 events whose value isn't a MIDI note or a note name with octave: left out"]`.

To name the tracks, change the file before writing it:

```js
const file = MidiFile.fromEvents([...bass, ...piano]); // bass on track 1, piano on track 2
file.tracks[1].name = "Bass";
```

A file read, through `events` and `fromEvents` and read again, gives the same notes, beat map, bars and keys: checked with `read` on 66,000 files and 277 million notes (all of Lakh clean, a quarter of LMD-full, MAESTRO, POP909, Groove, ASAP). Two other readers, mido and `@tonejs/midi`, read the same notes as `read` in a sample of 2,120 of the files written (from all those collections).
