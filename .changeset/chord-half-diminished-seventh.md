---
"@tonaljs/chord-type": patch
"tonal": patch
---

`ø7` is an alias of the half-diminished chord, like `h7` (and `ø9` and `h9` of the ninth): `Bø7` is B D F A. Before, `Chord.get("Bø7")` was empty, and so was the chord of the numeral `viiø7` in `Progression.fromRomanNumerals`.
