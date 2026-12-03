---
"@tonaljs/midi-file": minor
---

The sustain pedal: `pedals(file, { threshold, origin })` gives when the pedal (controller 64) of each channel is down, and `events(file, { sustain: true })` holds each note with the pedal of its channel (`Events.sustain`), keeping its key's duration as `keyDuration`.
