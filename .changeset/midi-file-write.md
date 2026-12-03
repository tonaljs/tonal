---
"@tonaljs/midi-file": minor
---

Write MIDI files:

- `write(file)`: the bytes of a file, from the shape `read` returns, so `read(write(file))` gives the same tracks and events back.
- `fromEvents(events, { ppq, beatMap, chart, keys, format })`: a file from tonal events (a MIDI number or a note name as value), with tempo events from a beat map, time signatures from a chart's played bars and key signatures. Positions off the grid of `ppq` move to the nearest tick, and what was left out or moved is said in `errors`; it never throws.
