---
"@tonaljs/chord-type": minor
"@tonaljs/scale-type": minor
"@tonaljs/chord": patch
---

Chord and scale type names for editors to suggest: `ChordTypeName` and `ScaleTypeName` still accept any string, and list the names, symbols and aliases in the dictionary (`KnownChordTypeName`, `KnownScaleTypeName`), so `ChordType.get`, `ScaleType.get` and `Chord.getChord` suggest them.
