---
"@tonaljs/progression": patch
"tonal": patch
---

`Progression.fromPattern` and `Progression.find` read a lowercase roman numeral as a minor chord, as `fromRomanNumerals` does: `fromPattern(["ii", "V", "I"], "C")` is `["Dm", "G", "C"]` (it was `["D", "G", "C"]`), and `find(["Dm", "G", "C"], ["ii", "V", "I"])` finds the progression in C. Named patterns are unchanged: their numerals already spell the minor chords out (`IIm7`).
