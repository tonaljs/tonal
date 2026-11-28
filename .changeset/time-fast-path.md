---
"@tonaljs/time": patch
---

Faster arithmetic on fractions: `add`, `sub`, `mul`, `div`, `compare`, `equal` and `toNumber` skip normalising inputs that are arrays of integers (1.2–1.6× faster each; sorting and slicing events about 2× faster). The results are the same as before.
