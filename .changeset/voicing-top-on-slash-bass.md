---
"@tonaljs/voicing": patch
"tonal": patch
---

`Voicing.get` and `Voicing.search` find a voicing when the `top` note is the bass of a slash chord: `Voicing.get("C/E", { top: "E4" })` is `["E3", "G3", "C4", "E4"]` (it was `[]`). The top note is a voice of its own, above the bass: without `voices` it adds one, so no chord tone is left out, and with `voices` the least important tone makes room for it.
