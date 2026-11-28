---
"@tonaljs/chord-detect": minor
"@tonaljs/scale": patch
---

`Chord.detect` names notes that have no chord type as a chord type plus tensions, the way `Chord.get` reads them: C Eb G B D F# is `CmM9#11`, C E G Bb F# A is `C7#11(13)`, and the 9 b13 chord with its fifth is `C9(b13)`. These names go after every other reading, so the names of chord types keep their order; `compose: false` leaves them out.

`Scale.chords` keeps naming chords by listed chord types only.
