---
"@tonaljs/midi": minor
"tonal": minor
---

`Midi.midiToNoteName(midi, { key })`: spell a MIDI number in a key ("A major", "F# minor", or a tonic alone). The notes of the key's scale as the scale spells them (in minor, the natural, harmonic and melodic scales); the others in a window of 12 fifths around the tonic, from the flat 6th to the sharp 1st in major and from the flat 2nd to the sharp 4th in minor. `Midi.midiToNoteName(61, { key: "A major" })` is `"C#4"`, and `{ key: "Ab major" }` gives `"Db4"`.
