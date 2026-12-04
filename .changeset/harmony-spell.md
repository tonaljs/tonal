---
"@tonaljs/harmony": minor
---

`Harmony.spell(events, { key | keys | chart | chords })`: spell MIDI notes (or note names) in time by the music around them. The same events come back with `value` spelled ("C#4"), every other field kept. Each note in the key at its start: a note outside the key that's a tone of the chord sounding takes the chord's spelling; a chromatic note going up a semitone to the next note of its line is its leading tone (G# to A); else a window of 12 fifths around the tonic (the flat 6th to the sharp 1st in major, the flat 2nd to the sharp 4th in minor). The keys come from `key`, `keys` (`MidiFile.keys`), the main key of a chart or chords (`Progression.keys`), or `Harmony.analyze`. On spelled scores (the half not used to choose the rules): 91% of the notes of piano scores from Bach to Scriabin, 90% of the same pieces played as MIDI, 98.4% of Mozart, Beethoven, Chopin and Dvořák, 99% of lead-sheet melodies, 97% of jazz walking bass lines with their chord symbols.

`Harmony.analyze` spells its keys as a whole: a key can be spelled 12 fifths away, and the spellings minimise the accidentals of each key's signature times its duration plus 32 per fifth a key change moves. A piece in Gb major with a Db7 is "Gb major" with Db7, no longer "F# major" with C#7; a short Gb major inside Db major stays Gb (no longer F#). A `key` option keeps its spelling.
