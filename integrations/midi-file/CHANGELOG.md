# @tonaljs/midi-file

## 0.1.2

### Patch Changes

- Updated dependencies [9987a6d]
  - @tonaljs/beat-map@0.1.1
  - @tonaljs/chart@1.2.3
  - @tonaljs/time@1.1.1

## 0.1.1

### Patch Changes

- @tonaljs/chart@1.2.2

## 0.1.0

### Minor Changes

- c1beb51: New integration `@tonaljs/midi-file`: read MIDI files (Standard MIDI Files).

  - `read(bytes)`: the file as written, every event of every track in ticks, with `errors` for what couldn't be read (it never throws: truncated tracks, missing tracks, running status after meta events).
  - `notes(file, { pairing })`: each note-on with its note-off, in ticks; a pitch played again while it sounds is stacked (default) or retriggered.
  - `events(file, { pairing, origin })`: the notes as tonal events in quarter notes, `{ value, start, duration, velocity, channel, track }`, with the MIDI note number as value.
  - `beatMap(file, { origin })`: the tempo events as a beat map (120 before the first, as MIDI says).
  - `chart(file, { origin })`: the time signature events as a chart without chords.
  - `keys(file, { origin })`: the key signatures, as `{ value: "Eb major", start, sharps, minor }`.

  Experimental: it starts at 0.x, so a minor version can change its API, and so can a minor version of `@tonaljs/events` or `@tonaljs/beat-map`, which it returns.

- 6c71cf5: `program` on notes: `MidiFile.notes` and `MidiFile.events` give the instrument of each note's channel when it starts (its last program change in the note's track, 0 before any), and `MidiFile.fromEvents` takes `program` and writes a program change where a track and channel change instrument, so the events of a file read keep their instruments.
- a67028f: The sustain pedal: `pedals(file, { threshold, origin })` gives when the pedal (controller 64) of each channel is down, and `events(file, { sustain: true })` holds each note with the pedal of its channel (`Events.sustain`), keeping its key's duration as `keyDuration`.
- 8880a6e: Write MIDI files:

  - `write(file)`: the bytes of a file, from the shape `read` returns, so `read(write(file))` gives the same tracks and events back.
  - `fromEvents(events, { ppq, beatMap, chart, keys, format })`: a file from tonal events (a MIDI number or a note name as value), with tempo events from a beat map, time signatures from a chart's played bars and key signatures. Positions off the grid of `ppq` move to the nearest tick, and what was left out or moved is said in `errors`; it never throws.

### Patch Changes

- Updated dependencies [55ed4f4]
- Updated dependencies [55ed4f4]
- Updated dependencies [55ed4f4]
- Updated dependencies [57d6bc6]
- Updated dependencies [e481ce3]
- Updated dependencies [e63ed81]
  - @tonaljs/beat-map@0.1.0
  - @tonaljs/midi@4.12.0
  - @tonaljs/time@1.1.0
  - @tonaljs/chart@1.2.1
