---
"@tonaljs/progression": patch
"tonal": patch
---

`Progression.toRomanNumerals` keeps the bass note of a slash chord: `C/E` is `I/E` in C, so it round-trips through `fromRomanNumerals`. Before, the bass was dropped and `C/E` came back as `I`.
