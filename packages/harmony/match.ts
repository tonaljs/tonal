import { type TimeValue, toNumber } from "@tonaljs/time";
import {
  type HarmonyWeights,
  modelOf,
  pcName,
  readNote,
  typesOf,
  type Vocabulary,
  weightsOf,
} from "./model";

/** What `Harmony.match` takes: a note name, a MIDI number, or an event of one. */
export type MatchNote =
  | string
  | number
  | { value: string | number; weight?: number; duration?: TimeValue | number };

/** The options of `Harmony.match`. */
export type MatchOptions = {
  /** The chord types to choose from: a vocabulary name or type names. Default "sevenths". */
  vocabulary?: Vocabulary;
  /** The bass, a note name or MIDI number. Default: the lowest note with an octave */
  bass?: string | number;
  /** Name a chord whose bass isn't its root as a slash chord. Default false. */
  slash?: boolean;
  /** The most chords to return. Default all. */
  limit?: number;
  /** The weights of the chord model (`outside`, `tension`, `bass`, `bassRoot`) */
  weights?: Partial<HarmonyWeights>;
};

/** A chord found by `Harmony.match`, with how well it explains the notes. */
export type MatchedChord = {
  /** The chord symbol, like "C7" or "Am7/G" */
  name: string;
  /** Its root, like "C" */
  tonic: string;
  /** Its chord type name, like "dominant seventh" */
  type: string;
  /**
   * The log-probability of the notes under the chord per unit of weight,
   * plus the bass's: 0 or less, higher is better
   */
  score: number;
};

/**
 * Find the chords that best explain some notes, best first: every chord of a
 * vocabulary (each root and chord type), scored by how likely the notes are
 * under it. Under a chord, its chord tones share most of the probability,
 * its available tensions (`Chord.tensions`: the 9 of a maj7, the b9 of a 7)
 * a little (`tension`, 0.02) and every other pitch class less
 * (`outside`, 0.014); the bass is the root with probability `bassRoot` (0.6),
 * another chord tone with the rest but 0.05, anything else 0.05. Each pitch
 * class counts by its notes' weight (`weight`, else `duration`, else 1),
 * normalised so the weights add to 1 (a note of weight 0 is left out), and the bass by `bass` (0.5). So a
 * chord with every note and the bass as its root wins, extra notes cost little
 * when they are the chord's tensions, and missing chord tones cost nothing:
 * a rootless voicing over its root in the bass names its chord.
 *
 * The bass is the `bass` option or the lowest note with an octave (names
 * without one count, but are never the bass). Roots are spelled as in the
 * notes when one of them has that pitch class, else with the fewer accidentals
 * (Db, Eb, F#, Ab, Bb). Equal scores go to the root nearer C going up, then to
 * the vocabulary's order. It returns `[]` when there are no valid notes or an
 * option isn't valid.
 *
 * @param notes - note names, MIDI numbers, or `{ value, weight?, duration? }`
 * @param options - `vocabulary`, `bass`, `slash`, `limit`, `weights`
 * @returns the chords, best first, `{ name, tonic, type, score }`
 * @example
 * Harmony.match(["C4", "E4", "G4", "Bb4"])[0].name; // => "C7"
 * Harmony.match(["E3", "B3", "D4", "G4"])[0].name; // => "Em7"
 * Harmony.match(["C2", "E3", "Bb3", "D4", "A4"])[0].name; // => "C7"
 * Harmony.match(["E3", "Bb3", "D4", "A4"], { bass: "C", limit: 2 }).map((c) => c.name); // => ["C7", "Am"]
 * Harmony.match(["G2", "C4", "E4", "G4"], { slash: true })[0].name; // => "C/G"
 */
export function match(
  notes: MatchNote[],
  options: MatchOptions = {},
): MatchedChord[] {
  if (!Array.isArray(notes) || options === null || typeof options !== "object")
    return [];
  const w = weightsOf(options.weights);
  const types = typesOf(options.vocabulary);
  const limit = options.limit ?? Infinity;
  if (!w || !types || !(limit >= 0)) return [];
  const weights = new Float64Array(12);
  const names: string[] = new Array(12).fill("");
  let total = 0;
  let lowest: number | null = null;
  let lowestPc = -1;
  for (const n of notes) {
    const isEvent = n !== null && typeof n === "object";
    const read = readNote(isEvent ? n.value : n);
    if (!read) continue;
    let weight = 1;
    if (isEvent && n.weight !== undefined) weight = n.weight;
    else if (isEvent && n.duration !== undefined)
      weight =
        typeof n.duration === "number"
          ? n.duration
          : (toNumber(n.duration) ?? NaN);
    if (typeof weight !== "number" || !Number.isFinite(weight) || weight <= 0)
      continue;
    weights[read.pc] += weight;
    total += weight;
    if (read.name && !names[read.pc]) names[read.pc] = read.name;
    if (read.height !== null && (lowest === null || read.height < lowest)) {
      lowest = read.height;
      lowestPc = read.pc;
    }
  }
  if (total <= 0) return [];
  let bass = lowestPc;
  if (options.bass !== undefined) {
    const b = readNote(options.bass);
    if (!b) return [];
    bass = b.pc;
    if (b.name && !names[b.pc]) names[b.pc] = b.name;
  }
  const { chords, logIn, logBass } = modelOf(types, w);
  const name = (pc: number) => names[pc] || pcName(pc);
  const out = chords.map((c, i) => {
    let score = 0;
    for (let pc = 0; pc < 12; pc++)
      if (weights[pc] > 0) score += (weights[pc] / total) * logIn[i * 12 + pc];
    if (bass >= 0) score += w.bass * logBass[i * 12 + bass];
    const tonic = name(c.root);
    const slash = options.slash && bass >= 0 && bass !== c.root;
    return {
      name: `${tonic}${c.symbol}${slash ? `/${name(bass)}` : ""}`,
      tonic,
      type: c.type.name,
      score,
    };
  });
  // a stable sort: ties keep the roots from C and the vocabulary's order
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
