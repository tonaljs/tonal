---
"@tonaljs/chord-type": patch
"@tonaljs/chord": patch
"tonal": patch
---

`Cm6/9` and `C-6/9` are the minor sixth added ninth, like `Cm69`. A chord type with a slash can also have a bass note now, so `Dm6/9/F` and `C6/9/E` parse instead of returning an empty chord. A symbol with two bass notes isn't valid: `C/E/G` was read as `C/E`, and now it's empty.
