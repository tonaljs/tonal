---
"@tonaljs/chord-detect": minor
"@tonaljs/scale": patch
---

`Chord.detect` names notes that have no chord type as a chord type plus tensions, the way `Chord.get` reads them: C Eb G B D F# is `CmM9#11`, C E G Bb F# A is `C7#11(13)`, and the 9 b13 chord with its fifth is `C9(b13)`. With one tension they go before the inversions (C Eb G Bb Db is `Cm7b9` first, then `Eb7add6/C`), with more, or on a diminished, sixth or augmented chord, after the inversions that have every note (`Fm11/C` before `C7sus4#9b13`, `D7b9/C` before `Cdim7(9)`); the names of chord types keep their order among themselves; `compose: false` leaves them out.

`Scale.chords` keeps naming chords by listed chord types only.
