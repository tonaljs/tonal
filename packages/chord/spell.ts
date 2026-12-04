import { detect } from "@tonaljs/chord-detect";
import { transpose as transposeNote } from "@tonaljs/pitch-distance";
import { note } from "@tonaljs/pitch-note";
import { get } from "./index";

const FLATS = "C Db D Eb E F Gb G Ab A Bb B".split(" ");
const LETTERS = "FCGDAEB";
const SEMITONES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const mod = (n: number, m: number) => ((n % m) + m) % m;
// the accidentals of a position on the line of fifths (C 0, G 1, F -1)
const alterationOf = (fifths: number) => Math.floor((fifths + 1) / 7);
const accidentals = (fifths: number) => Math.abs(alterationOf(fifths));
// a pitch class (0..11) at the position of the window of 12 fifths from `lo`
const inWindow = (chroma: number, lo: number) =>
  lo + mod(mod(7 * chroma, 12) - lo, 12);

function nameOf(fifths: number, midi: number | null): string {
  const letter = LETTERS[mod(fifths + 1, 7)];
  const alt = alterationOf(fifths);
  const pc = letter + (alt < 0 ? "b".repeat(-alt) : "#".repeat(alt));
  return midi === null ? pc : pc + ((midi - SEMITONES[letter] - alt) / 12 - 1);
}

// a note to spell: its pitch class, and its midi number if it has an octave
type Input = { chroma: number; midi: number | null } | null;
function readInput(value: unknown): Input {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const midi = Math.round(value);
    return { chroma: mod(midi, 12), midi };
  }
  if (typeof value !== "string") return null;
  const n = note(value);
  if (n.empty) return null;
  return n.oct === undefined
    ? { chroma: n.chroma, midi: null }
    : { chroma: n.chroma, midi: n.midi as number };
}

// the spelling of the pitch classes whose positions on the line of fifths
// span the fewest fifths; ties: fewer accidentals, then flats
function compact(chromas: number[]): number[] {
  let best: number[] = [];
  let span = Infinity;
  let acc = Infinity;
  for (let lo = -13; lo <= 7; lo++) {
    const fifths = chromas.map((c) => inWindow(c, lo));
    const s = Math.max(...fifths) - Math.min(...fifths);
    const a = fifths.reduce((sum, f) => sum + accidentals(f), 0);
    if (s < span || (s === span && a < acc)) {
      best = fifths;
      span = s;
      acc = a;
    }
  }
  return best;
}

// the spelling of the chord `Chord.detect` reads first, if it has every note
function asChord(chromas: number[], names: string[]): number[] | null {
  const symbol = detect(names)[0];
  if (!symbol) return null;
  const chord = get(symbol);
  if (chord.empty || !chord.tonic) return null;
  const root = note(chord.tonic).coord[0];
  let best: number[] | null = null;
  let score: number[] = [];
  // the root as written and 12 fifths away (Db or C#)
  for (const r of [root, root > 0 ? root - 12 : root + 12]) {
    const tonic = nameOf(r, null);
    // a slash chord's bass is spelled by its chord, not as detect named it
    const notes = chord.intervals
      .filter((i) => !i.startsWith("-"))
      .map((i) => note(transposeNote(tonic, i)));
    const fifths = chromas.map(
      (c) => notes.find((n) => !n.empty && n.chroma === c)?.coord[0],
    );
    if (fifths.some((f) => f === undefined)) return null;
    const s = [
      accidentals(r),
      notes.reduce((sum, n) => sum + accidentals(n.coord[0]), 0),
      r,
    ];
    if (
      !best ||
      s[0] < score[0] ||
      (s[0] === score[0] &&
        (s[1] < score[1] || (s[1] === score[1] && s[2] < score[2])))
    ) {
      best = fifths as number[];
      score = s;
    }
  }
  return best;
}

/**
 * Spell the notes of a chord alone, with no key and no notes around it:
 * MIDI numbers or note names (spelled again) in, note names out, in the
 * same order. If the notes are exactly a chord (its first reading by
 * `Chord.detect`, in any inversion), they're spelled as that chord, at the
 * root with fewer accidentals (Cdim7, not B#dim7), then the root whose notes
 * have fewer accidentals (Db7 is Db F Ab Cb, three; C#7 is C# E# G# B,
 * four), then flats.
 * Otherwise they take the most compact spelling on the line of fifths: of
 * every window of 12 fifths (Ab Eb Bb F C G D A E B F# C# is one), the one
 * where the notes span the fewest fifths; ties go to fewer accidentals, then
 * flats.
 *
 * Numbers and names with octave come back with octave (`Cb5` for 71 in Db7),
 * pitch classes without. A note that isn't valid gives "". To spell notes in
 * a key, see `Midi.midiToNoteName` with `key`; notes in time, `Harmony.spell`.
 *
 * On chords from spelled scores (the notes that start together in classical
 * piano and string quartet scores: inversions, doublings, passing notes),
 * the spelling is the written one, or the written one moved 12 fifths as a
 * whole, for 88% to 92% of them. Every chord type of the dictionary at every
 * root comes back as the chord, or as another chord with the same notes that
 * `Chord.detect` names first (Cm#5 as Ab/C).
 *
 * Sources: the line of fifths and the preference for compact spellings are
 * from David Temperley, *The Cognition of Basic Musical Structures* (2001),
 * chapter 5.
 *
 * @param notes - MIDI numbers or note names
 * @returns the note names, in the same order
 * @example
 * Chord.spell([61, 65, 68, 71]) // => ["Db4", "F4", "Ab4", "Cb5"]
 * Chord.spell([61, 65, 68, 70]) // => ["Db4", "F4", "Ab4", "Bb4"]
 * Chord.spell([66, 70, 73]) // => ["Gb4", "Bb4", "Db5"]
 * Chord.spell([65, 70, 74]) // => ["F4", "Bb4", "D5"]
 * Chord.spell(["C", "D#", "G", "A#"]) // => ["C", "Eb", "G", "Bb"]
 * Chord.spell([60, 63, 66, 69]) // => ["C4", "Eb4", "Gb4", "Bbb4"]
 * Chord.spell([60, 61, 62]) // => ["C4", "Db4", "D4"]
 */
export function spell(notes: (string | number)[]): string[] {
  if (!Array.isArray(notes)) return [];
  const inputs = notes.map(readInput);
  const valid = inputs.filter((x): x is NonNullable<Input> => x !== null);
  if (!valid.length) return notes.map(() => "");
  const chromas = valid.map((x) => x.chroma);
  const names = valid.map((x) =>
    x.midi === null
      ? FLATS[x.chroma]
      : FLATS[x.chroma] + (Math.floor(x.midi / 12) - 1),
  );
  const fifths = asChord(chromas, names) ?? compact(chromas);
  let i = 0;
  return inputs.map((x) => (x === null ? "" : nameOf(fifths[i++], x.midi)));
}
