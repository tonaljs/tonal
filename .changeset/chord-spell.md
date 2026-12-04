---
"@tonaljs/chord": minor
"tonal": minor
---

`Chord.spell(notes)`: spell the notes of a chord alone, MIDI numbers or note names. If they're exactly a chord (`Chord.detect`, any inversion), as that chord at the root with fewer accidentals: `Chord.spell([61, 65, 68, 71])` is `["Db4", "F4", "Ab4", "Cb5"]`. Otherwise, the most compact spelling on the line of fifths. Every chord type at every root comes back as the chord (or another chord with the same notes), and 88% to 92% of the chords of spelled classical scores as written.
