import { tensions as chordTensions } from "@tonaljs/chord";
import { get as chordType, type ChordType } from "@tonaljs/chord-type";
import { transpose } from "@tonaljs/pitch-distance";
import { note } from "@tonaljs/pitch-note";

/**
 * The weights of `Harmony.match` and `Harmony.analyze`: probabilities of the
 * chord model, exponents of the metric weight and scores (in units of a
 * log-probability per quarter note) of how chords fit a key and of changes.
 * See the README for how each one is used.
 */
export type HarmonyWeights = {
  /** The share of the pitch classes that aren't chord tones or tensions */
  outside: number;
  /** The share of the chord's available tensions (`Chord.tensions`) */
  tension: number;
  /** How much the bass counts, against all the notes of a frame */
  bass: number;
  /** The probability that the bass is the root */
  bassRoot: number;
  /** The exponent of the bass note's metric weight */
  bassOnset: number;
  /** The exponent of each note's metric weight */
  onset: number;
  /** How much the key profile counts, against the chords */
  key: number;
  /** The bonus of the tonic chord, when a chord starts */
  tonic: number;
  /** The cost of an applied dominant or leading-tone chord */
  applied: number;
  /** The cost of a chord borrowed from the parallel key */
  borrowed: number;
  /** The cost of any other chord outside the key */
  chromatic: number;
  /** The cost of a chord change */
  change: number;
  /** The extra cost of a chord change per level below the downbeat */
  changeOffBeat: number;
  /** The cost of a key change */
  keyChange: number;
};

/**
 * The default weights, tuned on half of a corpus of classical scores with
 * chords and keys labelled by experts, and checked on the other half, on pop
 * songs and on jazz charts.
 */
export const defaultWeights: Readonly<HarmonyWeights> = Object.freeze({
  outside: 0.014,
  tension: 0.02,
  bass: 0.5,
  bassRoot: 0.6,
  bassOnset: 0.75,
  onset: 0.3,
  key: 1.35,
  tonic: 0.75,
  applied: 0.14,
  borrowed: 0.84,
  chromatic: 2.25,
  change: 0.75,
  changeOffBeat: 0.25,
  keyChange: 8,
});

/** The chord types of the vocabularies by name. */
export const vocabularies: Readonly<
  Record<"triads" | "sevenths" | "jazz", readonly string[]>
> = Object.freeze({
  triads: Object.freeze(["", "m", "dim", "aug"]),
  sevenths: Object.freeze([
    "",
    "m",
    "dim",
    "aug",
    "7",
    "maj7",
    "m7",
    "m7b5",
    "dim7",
  ]),
  jazz: Object.freeze([
    "",
    "m",
    "dim",
    "aug",
    "7",
    "maj7",
    "m7",
    "m7b5",
    "dim7",
    "sus4",
    "7sus4",
    "6",
    "m6",
    "mMaj7",
  ]),
});

/** A vocabulary: a name of `vocabularies`, or chord type names. */
export type Vocabulary = keyof typeof vocabularies | readonly string[];

/** A chord of the model: a root and a type of the vocabulary. */
export type ModelChord = {
  root: number;
  /** The symbol written after the root: "", "m7", "maj7"… */
  symbol: string;
  type: ChordType;
  mask: number;
};

/** The chords of a vocabulary and the log probabilities of the chord model. */
export type Model = {
  chords: ModelChord[];
  /** Per chord and pitch class: log p(pitch class | chord) */
  logIn: Float64Array;
  /** Per chord and pitch class: log p(bass | chord) */
  logBass: Float64Array;
};

// the share of the bass that is neither the root nor a chord tone
const BASS_OUTSIDE = 0.05;

// Chord.tensions gives degree names; as intervals from the root
const TENSION: Record<string, string> = {
  b9: "2m",
  "9": "2M",
  "#9": "2A",
  "11": "4P",
  "#11": "4A",
  b13: "6m",
  "13": "6M",
  "7": "7M",
};

const maskOf = (chroma: string) =>
  parseInt(chroma.split("").reverse().join(""), 2);
const bits = (m: number) => {
  let n = 0;
  for (let i = 0; i < 12; i++) n += (m >> i) & 1;
  return n;
};

/** The weights with the defaults, or null if one isn't valid. */
export function weightsOf(
  weights: Partial<HarmonyWeights> | undefined,
): HarmonyWeights | null {
  if (weights === undefined) return defaultWeights;
  if (weights === null || typeof weights !== "object") return null;
  const w = { ...defaultWeights };
  for (const k of Object.keys(defaultWeights) as (keyof HarmonyWeights)[]) {
    const v = weights[k];
    if (v === undefined) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
    w[k] = v;
  }
  if (w.outside <= 0 || w.outside + w.tension >= 1) return null;
  if (w.bassRoot <= 0 || w.bassRoot >= 1 - BASS_OUTSIDE) return null;
  return w;
}

// the types of each vocabulary, read once
const TYPES = new Map<string, { symbol: string; type: ChordType }[] | null>();

/** The chord types of a vocabulary, or null if one isn't a chord type. */
export function typesOf(
  vocabulary: Vocabulary | undefined,
): { symbol: string; type: ChordType }[] | null {
  const names =
    vocabulary === undefined
      ? vocabularies.sevenths
      : typeof vocabulary === "string"
        ? vocabularies[vocabulary as keyof typeof vocabularies]
        : vocabulary;
  if (!Array.isArray(names) || !names.length) return null;
  const id = names.join(",");
  if (TYPES.has(id)) return TYPES.get(id) ?? null;
  const out: { symbol: string; type: ChordType }[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    if (typeof name !== "string") return remember(id, null);
    const type = chordType(name);
    if (type.empty) return remember(id, null);
    if (seen.has(type.chroma)) continue;
    seen.add(type.chroma);
    // the name as written when it's a symbol of the type, else its first
    // symbol ("" for major)
    const symbol = type.aliases.includes(name)
      ? name
      : type.name === "major"
        ? ""
        : type.aliases[0];
    out.push({ symbol, type });
  }
  return remember(id, out);
}

function remember<T>(id: string, value: T): T {
  if (TYPES.size < 100) TYPES.set(id, value as never);
  return value;
}

/** The chords of a vocabulary, root by root from C, and the chord model. */
export function modelOf(
  types: { symbol: string; type: ChordType }[],
  w: HarmonyWeights,
): Model {
  const chords: ModelChord[] = [];
  const tensionMasks: number[] = [];
  for (let root = 0; root < 12; root++)
    for (const { symbol, type } of types) {
      const base = maskOf(type.chroma);
      const mask = ((base << root) | (base >> (12 - root))) & 0xfff;
      let t = 0;
      for (const name of chordTensions(`C${symbol}`)) {
        const pc = note(transpose("C", TENSION[name] ?? "1P")).chroma;
        t |= 1 << ((pc + root) % 12);
      }
      chords.push({ root, symbol, type, mask });
      tensionMasks.push(t & ~mask);
    }
  const C = chords.length;
  const logIn = new Float64Array(C * 12);
  const logBass = new Float64Array(C * 12);
  for (let i = 0; i < C; i++) {
    const { mask, root } = chords[i];
    const n = bits(mask);
    // with no tension mass, tensions are like any other pitch class
    const tns = w.tension > 0 ? tensionMasks[i] : 0;
    const nt = bits(tns);
    const tension = nt > 0 ? w.tension : 0;
    for (let pc = 0; pc < 12; pc++) {
      const inChord = (mask >> pc) & 1;
      logIn[i * 12 + pc] = Math.log(
        inChord
          ? (1 - w.outside - tension) / n
          : (tns >> pc) & 1
            ? tension / nt
            : w.outside / (12 - n - nt),
      );
      logBass[i * 12 + pc] = Math.log(
        pc === root
          ? w.bassRoot
          : inChord
            ? (1 - w.bassRoot - BASS_OUTSIDE) / (n - 1)
            : BASS_OUTSIDE / (12 - n),
      );
    }
  }
  return { chords, logIn, logBass };
}

/** A note as `match` and `analyze` read it: a pitch class and a height. */
export type ReadNote = { pc: number; height: number | null; name: string };

/** A note name or a MIDI number, or null. */
export function readNote(value: unknown): ReadNote | null {
  if (typeof value === "number")
    return Number.isInteger(value) && value >= 0 && value <= 127
      ? { pc: value % 12, height: value, name: "" }
      : null;
  if (typeof value !== "string") return null;
  const n = note(value);
  if (n.empty) return null;
  return {
    pc: n.chroma,
    height: n.oct === undefined ? null : n.height,
    name: n.pc,
  };
}

// --- spelling ---

const MAJOR_TONICS = "C Db D Eb E F F# G Ab A Bb B".split(" ");
const MINOR_TONICS = "C C# D D# E F F# G G# A Bb B".split(" ");
const FLATS = "C Db D Eb E F Gb G Ab A Bb B".split(" ");
const SHARPS = "C C# D D# E F F# G G# A A# B".split(" ");
const NEUTRAL = "C C# D Eb E F F# G Ab A Bb B".split(" ");

/** The default spelling of a pitch class: as a major key's tonic. */
export const pcName = (pc: number) => MAJOR_TONICS[pc];

const MAJOR = ["1P", "2M", "3M", "4P", "5P", "6M", "7M"];
const NATURAL = ["1P", "2M", "3m", "4P", "5P", "6m", "7m"];
// the notes the harmonic and melodic minor add to the natural
const RAISED = ["7M", "6M"];

/** A key of the search: 0–11 major, 12–23 minor, by tonic. */
export type KeyInfo = {
  tonic: number;
  minor: boolean;
  /** The tonic, spelled */
  name: string;
  /** The pitch-class masks of its scales (minor: natural, harmonic, melodic) */
  scales: number[];
  /** The masks of the scales of its parallel key */
  parallel: number[];
  /** The roots of its major and minor triads, but the tonic */
  targets: Set<number>;
  /** The spelling of each pitch class: in the scale, else the signature's */
  spelling: string[];
};

const scaleMask = (tonic: number, intervals: string[]) =>
  intervals.reduce(
    (m, iv) => m | (1 << ((note(transpose("C", iv)).chroma + tonic) % 12)),
    0,
  );
const MAJOR_IV = MAJOR;
const HARMONIC_IV = ["1P", "2M", "3m", "4P", "5P", "6m", "7M"];
const MELODIC_IV = ["1P", "2M", "3m", "4P", "5P", "6M", "7M"];

/** The key of an index (0–11 major, 12–23 minor), with its tonic spelled. */
export function keyInfo(index: number, tonicName?: string): KeyInfo {
  const tonic = index % 12;
  const minor = index >= 12;
  const name = tonicName ?? (minor ? MINOR_TONICS : MAJOR_TONICS)[tonic];
  const scales = minor
    ? [NATURAL, HARMONIC_IV, MELODIC_IV].map((s) => scaleMask(tonic, s))
    : [scaleMask(tonic, MAJOR_IV)];
  const parallel = minor
    ? [scaleMask(tonic, MAJOR_IV)]
    : [NATURAL, HARMONIC_IV].map((s) => scaleMask(tonic, s));
  const within = (mask: number) => scales.some((s) => (mask & ~s) === 0);
  const targets = new Set<number>();
  for (let r = 0; r < 12; r++) {
    if (r === tonic) continue;
    const triad = (third: number) =>
      (1 << r) | (1 << ((r + third) % 12)) | (1 << ((r + 7) % 12));
    if (within(triad(4)) || within(triad(3))) targets.add(r);
  }
  // the scale's spelling, then the signature's direction
  const relative = minor ? (tonic + 3) % 12 : tonic;
  const major = MAJOR_TONICS[relative];
  const spelling = (
    major === "C"
      ? NEUTRAL
      : major.includes("b") || major === "F"
        ? FLATS
        : SHARPS
  ).slice();
  const steps = minor ? [...NATURAL, ...RAISED] : MAJOR;
  const done = new Set<number>();
  for (const iv of steps) {
    const n = note(transpose(name, iv));
    if (n.empty || done.has(n.chroma)) continue;
    done.add(n.chroma);
    spelling[n.chroma] = n.pc;
  }
  return { tonic, minor, name, scales, parallel, targets, spelling };
}

/**
 * The root of a chord spelled in a key: in its scale; an applied chord from
 * its target; else the signature's direction.
 */
export function rootIn(key: KeyInfo, chord: ModelChord): string {
  const { root } = chord;
  const inScale = key.scales.some((s) => (s >> root) & 1);
  if (!inScale) {
    const t = chord.type.name;
    const target =
      (t === "major" || t === "dominant seventh") &&
      key.targets.has((root + 5) % 12)
        ? [(root + 5) % 12, "5P"]
        : (t === "diminished" ||
              t === "diminished seventh" ||
              t === "half-diminished") &&
            key.targets.has((root + 1) % 12)
          ? [(root + 1) % 12, "-2m"]
          : null;
    if (target) {
      const n = note(
        transpose(key.spelling[target[0] as number], target[1] as string),
      );
      if (!n.empty) return n.pc;
    }
  }
  return key.spelling[root];
}

/** The scores of each chord in each key, paid when a chord starts. */
export function priorsOf(
  chords: ModelChord[],
  keys: KeyInfo[],
  w: HarmonyWeights,
): Float64Array {
  const C = chords.length;
  const out = new Float64Array(keys.length * C);
  keys.forEach((key, k) => {
    const within = (mask: number, s: number) => (mask & ~s) === 0;
    for (let i = 0; i < C; i++) {
      const c = chords[i];
      const t = c.type.name;
      let s: number;
      if (key.scales.some((sc) => within(c.mask, sc)))
        s =
          c.root === key.tonic &&
          (key.minor
            ? t === "minor" ||
              t === "minor seventh" ||
              t === "minor/major seventh"
            : t === "major" || t === "major seventh")
            ? w.tonic
            : 0;
      else if (
        (t === "major" || t === "dominant seventh") &&
        key.targets.has((c.root + 5) % 12)
      )
        s = -w.applied;
      else if (
        (t === "diminished" ||
          t === "diminished seventh" ||
          t === "half-diminished") &&
        key.targets.has((c.root + 1) % 12)
      )
        s = -w.applied;
      else if (key.parallel.some((sc) => within(c.mask, sc))) s = -w.borrowed;
      else s = -w.chromatic;
      out[k * C + i] = s;
    }
  });
  return out;
}
