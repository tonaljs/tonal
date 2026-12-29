---
"@tonaljs/progression": patch
"tonal": patch
---

`Progression.toRomanNumerals` keeps the bass of a slash chord as a degree of the chord root: `C/E` is `I/3` and `C/Bb` is `I/b7` in C, so it round-trips through `fromRomanNumerals` and transposes to another key (`I/3` is `G/B` in G). `fromRomanNumerals` reads the degree form and still accepts a bass note name (`I/E` is `C/E`); `I6/9` stays a 6/9 chord. Before, the bass was dropped and `C/E` came back as `I`.
