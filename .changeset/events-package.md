---
"@tonaljs/events": minor
---

A new package, `@tonaljs/events`: functions over lists of events, `{ value, start, duration, … }` in quarter notes as exact fractions, that keep every other field and never mutate their input.

- `end`, `sort`, `inRange(events, start, end)` (what starts in the half-open range) and `soundingAt(events, position)`.
- `shift`, `slice` (moved to 0 and cut at the end) and `merge` (several voices as one, sorted by start, stable).
- `mergeTies`: tied segments (`tie: "start" | "continue" | "stop"`) joined into one event; a tie with no partner stays as written.
- `byChord(events, chords)`: one span per chord (from `Chart.chords`), with the events that start under it and their `at`.
- `unroll(events, chart, options)`: a melody written over a chart's bars, played on its form (repeats, endings, jumps, choruses), the counterpart of `Chart.chords`. A lead sheet is a chart and a list of events.

Reserved fields: `staff`, `voice`, `tie`, `grace`, documented in `CONTRIBUTING.md`.

Experimental: it starts at 0.x and isn't part of `tonal` yet, so a minor version can change its API. Install it on its own.
