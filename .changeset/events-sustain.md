---
"@tonaljs/events": minor
---

`Events.sustain(events, pedals)`: hold events with a sustain pedal, as a piano does. An event released while the pedal is down (`{ start, duration }` spans) lasts until the pedal is up or the same `value` starts again; none is shortened, and the events made longer keep their duration as `keyDuration`, a new reserved field.
