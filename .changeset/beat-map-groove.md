---
"@tonaljs/beat-map": minor
---

Groove templates, `{ division, beat, offsets, velocities? }`: how each step of a beat is played, an offset in quarter notes (and a velocity factor) per step, in proportion between steps.

- `swing(ratio, { beat })`: the groove of a swing ratio (2 is a triplet swing).
- `grooveFrom(quantized, { division, beat, velocities })`: the groove of a performance, the median offset of each step from what `quantize` gives.
- `applyGroove(groove, position)`: where a written position is played; `straighten(groove, played)`, its inverse, before quantizing.
- `velocityAt(groove, position)`: the velocity factor of a position.
