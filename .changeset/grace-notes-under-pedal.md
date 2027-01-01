---
"@tonaljs/events": patch
"@tonaljs/midi-file": patch
---

With the sustain pedal down, grace notes keep their zero duration and leave a held note of the same pitch sounding in `Events.sustain` and `MidiFile.events` with `sustain: true`.
