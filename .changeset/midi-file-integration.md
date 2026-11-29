---
"@tonaljs/midi-file": major
---

New integration `@tonaljs/midi-file`: read MIDI files (Standard MIDI Files).

- `read(bytes)`: the file as written, every event of every track in ticks, with `errors` for what couldn't be read (it never throws: truncated tracks, missing tracks, running status after meta events).
- `notes(file, { pairing })`: each note-on with its note-off, in ticks; a pitch played again while it sounds is stacked (default) or retriggered.
- `events(file, { pairing, origin })`: the notes as tonal events in quarter notes, `{ value, start, duration, velocity, channel, track }`, with the MIDI note number as value.
- `beatMap(file, { origin })`: the tempo events as a beat map (120 before the first, as MIDI says).
- `chart(file, { origin })`: the time signature events as a chart without chords.
- `keys(file, { origin })`: the key signatures, as `{ value: "Eb major", start, sharps, minor }`.
