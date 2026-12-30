---
"@tonaljs/progression": patch
"tonal": patch
---

`Progression.toRomanNumerals` keeps the bass of a slash chord as a degree, so it round-trips through `fromRomanNumerals` and transposes to another key: `C/E` is `I/3`, `C/Bb` is `I/b7` and `Dm7/F` is `IIm7/b3` in C. Before, the bass was dropped and `C/E` came back as `I`. `fromRomanNumerals` reads the bass degree: without accidentals it's the note of the chord with that number (`ii7/3` is `Dm7/F`, `V7/7` is `G7/F`), and otherwise it's counted from the major scale of the chord root (`vi/7` is `Am/G#`). A bass note name is still accepted (`I/E` is `C/E`), and `I6/9` is a 6/9 chord.
