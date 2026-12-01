---
"@tonaljs/voicing": patch
"tonal": patch
---

`Voicing.get` and `Voicing.search` keep the spelling of the slash bass and of the `top` note: `G7/Bb` has a `Bb` bass (it was `A#`, the #9), and `{ top: "C5" }` on `A6` gives `C5` (it was `B#4`)
