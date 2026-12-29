# @tonaljs/harmony

## 0.1.2

### Patch Changes

- Updated dependencies [a6f1788]
- Updated dependencies [8f31565]
- Updated dependencies [7cde729]
  - @tonaljs/chord-type@5.5.2
  - @tonaljs/chord@6.9.2
  - @tonaljs/progression@4.12.3
  - @tonaljs/chart@1.2.3
  - @tonaljs/time@1.1.1

## 0.1.1

### Patch Changes

- Updated dependencies [dfd9f5d]
- Updated dependencies [1f85c80]
  - @tonaljs/chord-type@5.5.1
  - @tonaljs/chord@6.9.1
  - @tonaljs/progression@4.12.2
  - @tonaljs/chart@1.2.2

## 0.1.0

### Minor Changes

- 683f979: A new package, `@tonaljs/harmony`: chords and keys from notes.

  - `Harmony.analyze(events, { meter | bars | chart, frames, key, vocabulary, weights })`: the chords and keys of some notes over time, decided together, as spans `{ value, start, duration }`. A frame a beat (or half a beat); each gets a chord and a key, the Viterbi path over the 24 keys × the chords of a vocabulary. Notes count by how long they sound times their onset's metric weight; the bass most likely carries the root; a chord pays for how it fits the key (diatonic, applied, borrowed, chromatic); changes cost less on strong beats. Roots are spelled in the key found (Bb7 in F major, F#dim7 to G in C major).
  - `Harmony.match(notes, { bass, vocabulary, slash, limit, weights })`: every chord of a vocabulary ranked by how well it explains some notes, with no time involved. Tensions from `Chord.tensions` count as likely extra notes, so a rootless voicing over its root names its chord.
  - `Harmony.vocabularies` (`triads`, `sevenths` by default, `jazz`) and `Harmony.defaultWeights`, every number of the model by name.

  On classical scores labelled by experts it finds the root 69.9% of the time and the local key 82.3% (on the half of the corpus not used to tune it); on 909 pop songs, 90.6% of the roots.

  Experimental: it starts at 0.x and isn't part of `tonal` yet, so a minor version can change its API and its weights. Install it on its own.

- 57d6bc6: `Harmony.spell(events, { key | keys | chart | chords })`: spell MIDI notes (or note names) in time by the music around them. The same events come back with `value` spelled ("C#4"), every other field kept. Each note in the key at its start: a note outside the key that's a tone of the chord sounding takes the chord's spelling; a chromatic note going up a semitone to the next note of its line is its leading tone (G# to A); else a window of 12 fifths around the tonic (the flat 6th to the sharp 1st in major, the flat 2nd to the sharp 4th in minor). The keys come from `key`, `keys` (`MidiFile.keys`), the main key of a chart or chords (`Progression.keys`), or `Harmony.analyze`. On spelled scores (the half not used to choose the rules): 91% of the notes of piano scores from Bach to Scriabin, 90% of the same pieces played as MIDI, 98.4% of Mozart, Beethoven, Chopin and Dvořák, 99% of lead-sheet melodies, 97% of jazz walking bass lines with their chord symbols.

  `Harmony.analyze` spells its keys as a whole: a key can be spelled 12 fifths away, and the spellings minimise the accidentals of each key's signature times its duration plus 32 per fifth a key change moves. A piece in Gb major with a Db7 is "Gb major" with Db7, no longer "F# major" with C#7; a short Gb major inside Db major stays Gb (no longer F#). A `key` option keeps its spelling.

### Patch Changes

- 4b90394: `Harmony.analyze` (and `Harmony.spell`) take any number as a bar's start: a float that isn't a multiple of 1/1024, as a score reader gives after a triplet (`32 / 3`), is read as the nearest fraction in thirds, fifths or sevenths of 1/1024, else rounded to 1/1024. Before, one such bar made the whole result empty.
- Updated dependencies [f5e7797]
- Updated dependencies [57d6bc6]
- Updated dependencies [e481ce3]
- Updated dependencies [1cef604]
- Updated dependencies [e63ed81]
  - @tonaljs/chord-type@5.5.0
  - @tonaljs/chord@6.9.0
  - @tonaljs/time@1.1.0
  - @tonaljs/progression@4.12.1
  - @tonaljs/chart@1.2.1
