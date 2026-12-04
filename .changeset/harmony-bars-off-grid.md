---
"@tonaljs/harmony": patch
---

`Harmony.analyze` (and `Harmony.spell`) take any number as a bar's start: a float that isn't a multiple of 1/1024, as a score reader gives after a triplet (`32 / 3`), is read as the nearest fraction in thirds, fifths or sevenths of 1/1024, else rounded to 1/1024. Before, one such bar made the whole result empty.
