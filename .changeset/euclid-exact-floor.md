---
"@tonaljs/rhythm-pattern": patch
"tonal": patch
---

`RhythmPattern.euclid` places each beat with exact integer math. A rounded quotient put some beats one step early, so `euclid(44, 30)`, `euclid(46, 26)` and `euclid(52, 30)` (and 61 more longer loops up to 128 steps) were not maximally even.
