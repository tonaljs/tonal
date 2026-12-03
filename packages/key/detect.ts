import { note } from "@tonaljs/pitch-note";
import { type TimeValue, toNumber } from "@tonaljs/time";

/** A key found by `Key.detect`, with how well the notes fit it. */
export type DetectedKey = {
  /** The key, like "Eb major" or "C# minor" */
  name: string;
  /** Its tonic pitch class, like "Eb" */
  tonic: string;
  type: "major" | "minor";
  /**
   * The correlation of the notes' pitch-class weights with the key's
   * profile: from -1 to 1, higher is better
   */
  score: number;
};

/**
 * The name of a key profile: the weight of each pitch class in a key, from
 * listening experiments or from counts in a corpus.
 */
export type KeyProfileName =
  "krumhansl" | "aarden" | "temperley" | "bellman" | "simple";

/** The weights of the 12 pitch classes from the tonic, in major and minor. */
export type KeyProfile = { major: number[]; minor: number[] };

/** The options of `Key.detect`. */
export type DetectKeyOptions = {
  /** A profile by name, or the weights of your own. Default "temperley". */
  profile?: KeyProfileName | KeyProfile;
};

/** What `Key.detect` takes: a note name, a MIDI number, or an event of one. */
export type DetectKeyNote =
  string | number | { value: string | number; duration?: TimeValue };

/**
 * The profiles, from the tonic up by semitones, as published in Humdrum's
 * `keycor` documentation (Craig Sapp).
 */
const KEY_PROFILES: Readonly<Record<KeyProfileName, KeyProfile>> =
  Object.freeze({
    // Krumhansl and Kessler's probe-tone ratings
    krumhansl: {
      major: [
        6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
      ],
      minor: [
        6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
      ],
    },
    // Aarden's counts of the Essen folk song collection
    aarden: {
      major: [
        17.7661, 0.145624, 14.9265, 0.160186, 19.8049, 11.3587, 0.291248,
        22.062, 0.145624, 8.15494, 0.232998, 4.95122,
      ],
      minor: [
        18.2648, 0.737619, 14.0499, 16.8599, 0.702494, 14.4362, 0.702494,
        18.6161, 4.56621, 1.93186, 7.37619, 1.75623,
      ],
    },
    // Temperley's counts of the Kostka and Payne harmony textbook excerpts
    temperley: {
      major: [
        0.748, 0.06, 0.488, 0.082, 0.67, 0.46, 0.096, 0.715, 0.104, 0.366,
        0.057, 0.4,
      ],
      minor: [
        0.712, 0.084, 0.474, 0.618, 0.049, 0.46, 0.105, 0.747, 0.404, 0.067,
        0.133, 0.33,
      ],
    },
    // Bellman's counts of classical music
    bellman: {
      major: [
        16.8, 0.86, 12.95, 1.41, 13.49, 11.93, 1.25, 20.28, 1.8, 8.04, 0.62,
        10.57,
      ],
      minor: [
        18.16, 0.69, 12.99, 13.34, 1.07, 11.15, 1.38, 21.07, 7.49, 1.53, 0.92,
        10.21,
      ],
    },
    // Sapp's simple weights: tonic and fifth, the other scale notes, the rest
    simple: {
      major: [2, 0, 1, 0, 1, 1, 0, 2, 0, 1, 0, 1],
      minor: [2, 0, 1, 1, 0, 1, 0, 2, 1, 0, 0.5, 0.5],
    },
  });

// the tonics, by pitch class: the spelling with fewer accidentals, and with
// six of each, sharps (F# major, D# minor)
const MAJOR_TONICS = "C Db D Eb E F F# G Ab A Bb B".split(" ");
const MINOR_TONICS = "C C# D D# E F F# G G# A Bb B".split(" ");
// the accidentals of each key's signature, by tonic pitch class
const MAJOR_SIGNATURE = [0, 5, 2, 3, 4, 1, 6, 1, 4, 3, 2, 5];
const MINOR_SIGNATURE = [3, 4, 1, 6, 1, 4, 3, 2, 5, 0, 5, 2];

/**
 * Find the key of some notes: every major and minor key, ranked by how well
 * the notes fit it, best first. The notes are counted by pitch class (each
 * note once, or for its `duration` when it's an event), and the counts are
 * compared with a key profile, the weight of each pitch class in a key, by
 * their correlation (the Krumhansl–Schmuckler algorithm). Short or
 * chromatic passages are ambiguous: a key and its relative score close, so
 * look at the scores, not only at the first key. Equal scores go to the key
 * with fewer accidentals, then to major, then to the tonic nearer C going up.
 * Tonics are spelled with the signature of fewer accidentals (Db major, C#
 * minor; F# major and D# minor with six). It returns `[]` when there are no
 * notes, or when every pitch class weighs the same.
 *
 * Sources: Carol L. Krumhansl, *Cognitive Foundations of Musical Pitch*
 * (1990): the algorithm (with Mark Schmuckler) and the probe-tone profiles of
 * Krumhansl and Kessler (`"krumhansl"`). David Temperley, *Music and
 * Probability* (2007): the profiles from the excerpts of Kostka and Payne's
 * *Tonal Harmony* (`"temperley"`, the default). Bret Aarden, *Dynamic
 * Melodic Expectancy* (dissertation, 2003): from the Essen folk songs
 * (`"aarden"`). Héctor Bellman, "About the determination of key of a musical
 * excerpt" (2005) (`"bellman"`). Craig Sapp, *Computational Methods for the
 * Analysis of Musical Structure* (dissertation, 2011): the simple weights
 * (`"simple"`). The values are those of Humdrum's `keycor` documentation.
 *
 * @param notes - note names ("C4" or "C"), MIDI numbers, or events `{ value,
 * duration }`: the duration (quarter notes, or any number, like seconds)
 * weighs the note, and an event without one counts once
 * @param options - `profile`: a name, or `{ major, minor }` weights from the
 * tonic up
 * @returns the 24 keys, best first, `{ name, tonic, type, score }`
 * @example
 * Key.detect(["C4", "E4", "G4", "F4", "D4", "B3", "C4"])[0].name; // => "C major"
 * Key.detect(["A3", "C4", "E4", "G#4", "B4", "A4"]).map((k) => k.name).slice(0, 2); // => ["A minor", "A major"]
 * Key.detect([{ value: "D4", duration: 2 }, { value: "F4", duration: 1 }, { value: "A4", duration: 1 }, { value: "C#5", duration: [1, 2] }])[0].name; // => "D minor"
 */
export function detect(
  notes: DetectKeyNote[],
  options: DetectKeyOptions = {},
): DetectedKey[] {
  const profile = profileOf(options?.profile);
  if (!profile || !Array.isArray(notes)) return [];
  const weights = new Array(12).fill(0);
  for (const n of notes) {
    const value = n !== null && typeof n === "object" ? n.value : n;
    const pc = chromaOf(value);
    if (pc === null) continue;
    let weight = 1;
    if (n !== null && typeof n === "object" && n.duration !== undefined) {
      // any number weighs (seconds too); fractions and strings as time values
      const d =
        typeof n.duration === "number" ? n.duration : toNumber(n.duration);
      if (d === null || !Number.isFinite(d) || d < 0) continue;
      weight = d;
    }
    weights[pc] += weight;
  }
  const keys: DetectedKey[] = [];
  for (const type of ["major", "minor"] as const) {
    for (let tonic = 0; tonic < 12; tonic++) {
      const score = correlation(weights, profile[type], tonic);
      if (score === null) return [];
      const name = (type === "major" ? MAJOR_TONICS : MINOR_TONICS)[tonic];
      keys.push({ name: `${name} ${type}`, tonic: name, type, score });
    }
  }
  const signature = (k: DetectedKey) =>
    (k.type === "major" ? MAJOR_SIGNATURE : MINOR_SIGNATURE)[
      chromaOf(k.tonic) as number
    ];
  // scores equal but for rounding (symmetric inputs) are ties
  return keys.sort(
    (a, b) =>
      (Math.abs(b.score - a.score) > 1e-12 ? b.score - a.score : 0) ||
      signature(a) - signature(b) ||
      (a.type === b.type ? 0 : a.type === "major" ? -1 : 1),
  );
}

function profileOf(
  profile: KeyProfileName | KeyProfile | undefined,
): KeyProfile | null {
  if (profile === undefined) return KEY_PROFILES.temperley;
  if (typeof profile === "string")
    return KEY_PROFILES[profile as KeyProfileName] ?? null;
  const ok = (w: unknown) =>
    Array.isArray(w) &&
    w.length === 12 &&
    w.every((x) => typeof x === "number" && Number.isFinite(x));
  return profile && ok(profile.major) && ok(profile.minor) ? profile : null;
}

function chromaOf(value: unknown): number | null {
  if (typeof value === "number")
    return Number.isInteger(value) ? ((value % 12) + 12) % 12 : null;
  if (typeof value !== "string") return null;
  const n = note(value);
  return n.empty ? null : n.chroma;
}

/**
 * The Pearson correlation of the weights with the profile rotated to a
 * tonic, or null if the weights don't vary (no notes, or all the same).
 */
function correlation(
  weights: number[],
  profile: number[],
  tonic: number,
): number | null {
  const mw = weights.reduce((a, b) => a + b, 0) / 12;
  const mp = profile.reduce((a, b) => a + b, 0) / 12;
  let top = 0;
  let ww = 0;
  let pp = 0;
  for (let pc = 0; pc < 12; pc++) {
    const w = weights[pc] - mw;
    const p = profile[(pc - tonic + 12) % 12] - mp;
    top += w * p;
    ww += w * w;
    pp += p * p;
  }
  if (ww === 0) return null;
  return pp === 0 ? 0 : top / Math.sqrt(ww * pp);
}
