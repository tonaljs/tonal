---
"@tonaljs/array": patch
"@tonaljs/collection": patch
"tonal": patch
---

`Array.shuffle` and `Collection.shuffle`: a `rnd` function that returns 1 (the top of the documented 0 to 1 range) no longer reads past the end of the array and leaves an `undefined` in it.
