---
"@tonaljs/chart": patch
"tonal": patch
---

`Chart.parse` places more chords than pulses by the beats of the meter, instead of splitting the bar equally: in 6/8, `| C F G A |` is 2+2+1+1 eighths. Now that 6/4 is compound, its two pulses are dotted halves (`| C F |` is 3+3 beats) and `| C F G A |` stays on the quarters. In a bar where some chords have a position, a chord without one goes on the next beat when there are no more pulses.
