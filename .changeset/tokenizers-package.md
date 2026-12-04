---
"@tonaljs/tokenizers": minor
---

New package `@tonaljs/tokenizers`, the first of the ML packages (in `ml/`): tokens for symbolic music models from tonal events, and back. `Remi` reads a MidiTok tokenizer file (3.0 and 3.1 vocabularies) or makes one from MidiTok's options, encodes notes with meters and tempos to REMI tokens and ids as MidiTok does, and decodes tokens to notes, meters and tempos. `Anticipation` gives the Anticipatory Music Transformer's arrival-time tokens, and `CompoundNote` one row a note (delta, pitch, duration, velocity) in steps of 1/48 of a second.
