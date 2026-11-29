---
"@tonaljs/chart": patch
"tonal": patch
---

`Chart.unroll` plays two forms of real lead sheets that unrolled to `[]` with no problem: a `:|` after a group of endings without its own `|:` (`|1 C :|2 D || E :|`) goes back to the bar after the group, not into it; and a jump al 1st ending plays the first ending and goes on past the group. 96 of 98 charts that played nothing in 13,870 lead sheets now play.
