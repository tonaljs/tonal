---
"@tonaljs/harmony": minor
---

A new package, `@tonaljs/harmony`: chords and keys from notes.

- `Harmony.analyze(events, { meter | bars | chart, frames, key, vocabulary, weights })`: the chords and keys of some notes over time, decided together, as spans `{ value, start, duration }`. A frame a beat (or half a beat); each gets a chord and a key, the Viterbi path over the 24 keys × the chords of a vocabulary. Notes count by how long they sound times their onset's metric weight; the bass most likely carries the root; a chord pays for how it fits the key (diatonic, applied, borrowed, chromatic); changes cost less on strong beats. Roots are spelled in the key found (Bb7 in F major, F#dim7 to G in C major).
- `Harmony.match(notes, { bass, vocabulary, slash, limit, weights })`: every chord of a vocabulary ranked by how well it explains some notes, with no time involved. Tensions from `Chord.tensions` count as likely extra notes, so a rootless voicing over its root names its chord.
- `Harmony.vocabularies` (`triads`, `sevenths` by default, `jazz`) and `Harmony.defaultWeights`, every number of the model by name.

On classical scores labelled by experts it finds the root 69.9% of the time and the local key 82.1% (on the half of the corpus not used to tune it); on 909 pop songs, 90.6% of the roots.

Experimental: it starts at 0.x and isn't part of `tonal` yet, so a minor version can change its API and its weights. Install it on its own.
