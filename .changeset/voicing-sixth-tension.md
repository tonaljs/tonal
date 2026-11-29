---
"@tonaljs/voicing": patch
"tonal": patch
---

`extensions: "available"` no longer adds the 13 to a 6 chord (it's the 6): with `bass: "root"`, a sixth chord over its 3rd or 5th on some roots (G6/D, F6/A, F6/C) gave no voicing.
