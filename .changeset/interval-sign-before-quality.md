---
"@tonaljs/pitch-interval": patch
"@tonaljs/interval": patch
---

Intervals with the quality first accept the sign before the quality too: `Interval.get("-m3")` is `-3m`, like `"m-3"` and `"-3m"`.
