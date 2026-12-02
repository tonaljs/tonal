---
"@tonaljs/beat-map": minor
---

New package `@tonaljs/beat-map`: from musical time to seconds and back. A beat map is a sorted list of `{ position, time }` (quarter notes, seconds), at a constant rate between entries:

- `fromTempos`: a beat map from tempo changes (`{ position, qpm }`, quarter notes per minute); position 0 is at 0 seconds.
- `fromBeats`: a beat map from the times of beats (a beat tracker, tapped beats), with the beat's length and the first beat's position.
- `toSeconds` and `toPosition`: a position to its time and back; `toPosition` returns a number, since what's played isn't on a grid.
- `tempos`: the tempo from each entry to the next.

Experimental: it starts at 0.x and isn't part of `tonal` yet, so a minor version can change its API. Install it on its own.
