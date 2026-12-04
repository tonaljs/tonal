---
"@tonaljs/midi-file": minor
---

`program` on notes: `MidiFile.notes` and `MidiFile.events` give the instrument of each note's channel when it starts (its last program change in the note's track, 0 before any), and `MidiFile.fromEvents` takes `program` and writes a program change where a track and channel change instrument, so the events of a file read keep their instruments.
