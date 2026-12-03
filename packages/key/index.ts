import { tritoneSubstitute } from "@tonaljs/chord";
import { transpose, transposeFifths } from "@tonaljs/note";
import { accToAlt, altToAcc, note } from "@tonaljs/pitch-note";
import { get as roman } from "@tonaljs/roman-numeral";
import {
  analyze,
  type AnalyzeChordOptions,
  type ChordReading,
  keyForms,
} from "./analyze";

import {
  type BorrowedChord,
  borrowedChordsOf,
  type KeySubstitute,
  type KeySubstitutesOptions,
  keySubstitutes,
} from "./substitutes";

import {
  type PivotChord,
  pivotChordsOf,
  type PivotChordsOptions,
} from "./pivot";

export { detect } from "./detect";
export type {
  DetectedKey,
  DetectKeyNote,
  DetectKeyOptions,
  KeyProfile,
  KeyProfileName,
} from "./detect";
export type { AnalyzeChordOptions, ChordReading, ChordSource } from "./analyze";
export type { PivotChord, PivotChordsOptions } from "./pivot";
export type {
  BorrowedChord,
  KeySubstitute,
  KeySubstituteKind,
  KeySubstitutesOptions,
} from "./substitutes";

const Empty: readonly string[] = Object.freeze([] as string[]);

export interface Key {
  readonly type: "major" | "minor";
  /** The tonic pitch class, like "F". Empty for an invalid key. */
  readonly tonic: string;
  /** Number of accidentals in the key signature: positive for sharps, negative for flats. */
  readonly alteration: number;
  /** The key signature as accidentals: "" (none), "bb" (two flats), "###" (three sharps). */
  readonly keySignature: string;
}

const NoKey: Key = {
  type: "major",
  tonic: "",
  alteration: 0,
  keySignature: "",
};

export interface KeyScale {
  readonly tonic: string;
  /** Roman numeral of each degree, like ["I", "II", "bIII", ...]. */
  readonly grades: readonly string[];
  /** Interval from the tonic to each degree, like ["1P", "2M", "3M", ...]. */
  readonly intervals: readonly string[];
  /** Notes of the scale, one per degree. */
  readonly scale: readonly string[];
  /** Triad of each degree, like ["F", "Gm", "Am", ...]. */
  readonly triads: readonly string[];
  /** Seventh chord of each degree, like ["Fmaj7", "Gm7", ...]. */
  readonly chords: readonly string[];
  /** Harmonic function of each chord: "T" (tonic), "SD" (subdominant) or "D" (dominant). Empty string if none. */
  readonly chordsHarmonicFunction: readonly string[];
  /** Scale that fits each chord, like ["F major", "G dorian", ...]. */
  readonly chordScales: readonly string[];
  /** Dominant seventh chord that resolves to each degree ("" if the degree has none), like ["", "D7", "E7", ...] for F major. */
  readonly secondaryDominants: readonly string[];
  /** The ii chord that precedes each secondary dominant ("" if none): a minor seventh, or a half-diminished chord when the target is minor. */
  readonly secondaryDominantSupertonics: readonly string[];
  /** Tritone substitution of each secondary dominant ("" if none): the dominant seventh a tritone away, spelled a diminished fifth above it (Gb7 for C7) unless that needs a double flat or sharp (A7, not Bbb7, for Eb7). */
  readonly substituteDominants: readonly string[];
  /** The minor seventh ii chord that precedes each substitute dominant ("" if none). */
  readonly substituteDominantSupertonics: readonly string[];

  /** @deprecated use secondaryDominantSupertonics */
  readonly secondaryDominantsMinorRelative: readonly string[];
  /** @deprecated use substituteDominantSupertonics */
  readonly substituteDominantsMinorRelative: readonly string[];
}

const NoKeyScale: KeyScale = {
  tonic: "",
  grades: Empty,
  intervals: Empty,
  scale: Empty,
  triads: Empty,
  chords: Empty,
  chordsHarmonicFunction: Empty,
  chordScales: Empty,
  secondaryDominants: Empty,
  secondaryDominantSupertonics: Empty,
  substituteDominantsMinorRelative: Empty,
  substituteDominants: Empty,
  substituteDominantSupertonics: Empty,
  secondaryDominantsMinorRelative: Empty,
};

export interface MajorKey extends Key, KeyScale {
  readonly type: "major";
  /** Tonic of the relative minor key, like "D" for "F". */
  readonly minorRelative: string;
  readonly scale: readonly string[];
  readonly substituteDominants: readonly string[];
  readonly secondaryDominantSupertonics: readonly string[];
  /** @deprecated use substituteDominantSupertonics */
  readonly substituteDominantsMinorRelative: readonly string[];
}

const NoMajorKey: MajorKey = {
  ...NoKey,
  ...NoKeyScale,
  type: "major",
  minorRelative: "",
  scale: Empty,
  substituteDominants: Empty,
  secondaryDominantSupertonics: Empty,
  substituteDominantsMinorRelative: Empty,
};

export interface MinorKey extends Key {
  readonly type: "minor";
  /** Tonic of the relative major key, like "C" for "A". */
  readonly relativeMajor: string;
  /** Natural minor (aeolian) scale and its chords. */
  readonly natural: KeyScale;
  /** Harmonic minor scale and its chords. */
  readonly harmonic: KeyScale;
  /** Melodic minor (ascending) scale and its chords. */
  readonly melodic: KeyScale;
}

const NoMinorKey: MinorKey = {
  ...NoKey,
  type: "minor",
  relativeMajor: "",
  natural: NoKeyScale,
  harmonic: NoKeyScale,
  melodic: NoKeyScale,
};

export type KeyChord = {
  /** Chord symbol, like "Dm7". */
  name: string;
  /** Functions the chord plays in the key: "T", "SD", "D", or "V/II", "ii/V", "subV/II", "subii/II" for secondary and substitute dominants. */
  roles: string[];
};

const mapScaleToType = (scale: string[], list: string[], sep = "") =>
  list.map((type, i) => `${scale[i]}${sep}${type}`);

function keyScale(
  grades: string[],
  triads: string[],
  chordTypes: string[],
  harmonicFunctions: string[],
  chordScales: string[],
) {
  return (tonic: string): KeyScale => {
    const intervals = grades.map((gr) => roman(gr).interval || "");
    const scale = intervals.map((interval) => transpose(tonic, interval));
    const chords = mapScaleToType(scale, chordTypes);
    const secondaryDominants = scale
      .map((note) => transpose(note, "5P"))
      .map((note) =>
        // A secondary dominant is a V chord which:
        // 1. is not diatonic to the key,
        // 2. it must have a diatonic root.
        scale.includes(note) && !chords.includes(note + "7") ? note + "7" : "",
      );

    const secondaryDominantSupertonics = supertonics(
      secondaryDominants,
      triads,
    );
    const substituteDominants = secondaryDominants.map((chord) =>
      chord ? tritoneSubstitute(chord) : "",
    );
    const substituteDominantSupertonics =
      substituteSupertonics(substituteDominants);

    return {
      tonic,
      grades,
      intervals,
      scale,
      triads: mapScaleToType(scale, triads),
      chords,
      chordsHarmonicFunction: harmonicFunctions.slice(),
      chordScales: mapScaleToType(scale, chordScales, " "),
      secondaryDominants,
      secondaryDominantSupertonics,
      substituteDominants,
      substituteDominantSupertonics,

      // deprecated aliases
      secondaryDominantsMinorRelative: secondaryDominantSupertonics,
      substituteDominantsMinorRelative: substituteDominantSupertonics,
    };
  };
}

// The root of the ii chord of a dominant: a fifth above its root
const supertonicRoot = (dominant: string) =>
  transpose(dominant.slice(0, -1), "5P");

// The ii of a secondary dominant takes its quality from the target: a ii-V
// into a minor or diminished chord uses a half-diminished ii (Em7b5 A7 Dm),
// and into a major or augmented chord a minor seventh ii (Gm7 C7 F)
const supertonics = (dominants: string[], targetTriads: string[]) =>
  dominants.map((chord, index) => {
    if (!chord) return "";
    const target = targetTriads[index];
    const isMinor = target === "m" || target === "dim";
    return supertonicRoot(chord) + (isMinor ? "m7b5" : "m7");
  });

// A substitute dominant doesn't resolve to the key it points to (Eb7 resolves
// to Dm, not Ab), so its ii is always a minor seventh: Bbm7 Eb7 Dm
const substituteSupertonics = (dominants: string[]) =>
  dominants.map((chord) => (chord ? supertonicRoot(chord) + "m7" : ""));

const distInFifths = (from: string, to: string) => {
  const f = note(from);
  const t = note(to);
  return f.empty || t.empty ? 0 : t.coord[0] - f.coord[0];
};

const MajorScale = keyScale(
  "I II III IV V VI VII".split(" "),
  " m m   m dim".split(" "),
  "maj7 m7 m7 maj7 7 m7 m7b5".split(" "),
  "T SD T SD D T D".split(" "),
  "major,dorian,phrygian,lydian,mixolydian,minor,locrian".split(","),
);
const NaturalScale = keyScale(
  "I II bIII IV V bVI bVII".split(" "),
  "m dim  m m  ".split(" "),
  "m7 m7b5 maj7 m7 m7 maj7 7".split(" "),
  "T SD T SD D SD SD".split(" "),
  "minor,locrian,major,dorian,phrygian,lydian,mixolydian".split(","),
);
const HarmonicScale = keyScale(
  "I II bIII IV V bVI VII".split(" "),
  "m dim aug m   dim".split(" "),
  "mMaj7 m7b5 +maj7 m7 7 maj7 o7".split(" "),
  "T SD T SD D SD D".split(" "),
  "harmonic minor,locrian 6,major augmented,dorian #4,phrygian dominant,lydian #9,ultralocrian".split(
    ",",
  ),
);
const MelodicScale = keyScale(
  "I II bIII IV V VI VII".split(" "),
  "m m aug   dim dim".split(" "),
  "m6 m7 +maj7 7 7 m7b5 m7b5".split(" "),
  "T SD T SD D  ".split(" "),
  "melodic minor,dorian b2,lydian augmented,lydian dominant,mixolydian b6,locrian #2,altered".split(
    ",",
  ),
);

/**
 * Get a major key: its signature, scale, triads, seventh chords, harmonic
 * functions and secondary and substitute dominants. For an invalid tonic
 * it returns a key with empty strings and arrays.
 *
 * @param tonic - the tonic note or pitch class, like "F" or "Bb"
 * @example
 * Key.majorKey("F").scale; // => ["F", "G", "A", "Bb", "C", "D", "E"]
 * Key.majorKey("F").chords; // => ["Fmaj7", "Gm7", "Am7", "Bbmaj7", "C7", "Dm7", "Em7b5"]
 * Key.majorKey("F").keySignature; // => "b"
 */
export function majorKey(tonic: string): MajorKey {
  const pc = note(tonic).pc;
  if (!pc) return NoMajorKey;

  const keyScale = MajorScale(pc);
  const alteration = distInFifths("C", pc);

  return {
    ...keyScale,
    type: "major",
    minorRelative: transpose(pc, "-3m"),
    alteration,
    keySignature: altToAcc(alteration),
  };
}

/**
 * Get the chords available in a major key, each with the roles it plays:
 * diatonic chords ("T", "SD", "D") and secondary and substitute dominants
 * with their supertonics ("V/II", "ii/V", "subV/II"...). Returns an empty
 * array for an invalid tonic.
 *
 * @param tonic - the tonic note or pitch class, like "C"
 * @returns array of { name: string, roles: string[] }
 * @example
 * Key.majorKeyChords("C").slice(0, 3); // => [{ name: "Cmaj7", roles: ["T"] }, { name: "Dm7", roles: ["SD"] }, { name: "Em7", roles: ["T"] }]
 */
export function majorKeyChords(tonic: string): KeyChord[] {
  const key = majorKey(tonic);
  const chords: KeyChord[] = [];
  keyChordsOf(key, chords);
  return chords;
}

/**
 * Get the chords available in a minor key, each with the roles it plays. It
 * merges the chords of the natural, harmonic and melodic scales, so a chord
 * that appears in several scales has all its roles. Returns an empty array
 * for an invalid tonic.
 *
 * @param tonic - the tonic note or pitch class, like "A"
 * @returns array of { name: string, roles: string[] }
 * @example
 * Key.minorKeyChords("A").slice(0, 2); // => [{ name: "Am7", roles: ["T", "ii/bVII"] }, { name: "Bm7b5", roles: ["SD", "ii/I"] }]
 */
export function minorKeyChords(tonic: string): KeyChord[] {
  const key = minorKey(tonic);
  const chords: KeyChord[] = [];
  keyChordsOf(key.natural, chords);
  keyChordsOf(key.harmonic, chords);
  keyChordsOf(key.melodic, chords);
  return chords;
}

function keyChordsOf(key: KeyScale, chords: KeyChord[]) {
  const updateChord = (name: string, newRole: string) => {
    if (!name) return;
    let keyChord = chords.find((chord) => chord.name === name);
    if (!keyChord) {
      keyChord = { name, roles: [] };
      chords.push(keyChord);
    }
    if (newRole && !keyChord.roles.includes(newRole)) {
      keyChord.roles.push(newRole);
    }
  };

  key.chords.forEach((chordName, index) =>
    updateChord(chordName, key.chordsHarmonicFunction[index]),
  );
  key.secondaryDominants.forEach((chordName, index) =>
    updateChord(chordName, `V/${key.grades[index]}`),
  );
  key.secondaryDominantSupertonics.forEach((chordName, index) =>
    updateChord(chordName, `ii/${key.grades[index]}`),
  );
  key.substituteDominants.forEach((chordName, index) =>
    updateChord(chordName, `subV/${key.grades[index]}`),
  );
  key.substituteDominantSupertonics.forEach((chordName, index) =>
    updateChord(chordName, `subii/${key.grades[index]}`),
  );
}

/**
 * Get a minor key: its signature, relative major and the scale, chords and
 * dominants of its natural, harmonic and melodic forms. For an invalid tonic
 * it returns a key with empty strings and arrays.
 *
 * @param tnc - the tonic note or pitch class, like "A"
 * @example
 * Key.minorKey("A").relativeMajor; // => "C"
 * Key.minorKey("A").harmonic.scale; // => ["A", "B", "C", "D", "E", "F", "G#"]
 * Key.minorKey("A").natural.chords; // => ["Am7", "Bm7b5", "Cmaj7", "Dm7", "Em7", "Fmaj7", "G7"]
 */
export function minorKey(tnc: string): MinorKey {
  const pc = note(tnc).pc;
  if (!pc) return NoMinorKey;

  const alteration = distInFifths("C", pc) - 3;
  return {
    type: "minor",
    tonic: pc,
    relativeMajor: transpose(pc, "3m"),
    alteration,
    keySignature: altToAcc(alteration),
    natural: NaturalScale(pc),
    harmonic: HarmonicScale(pc),
    melodic: MelodicScale(pc),
  };
}

/**
 * Get the tonic of the major key with the given key signature, or null if
 * the signature is not valid.
 *
 * @param sig - accidentals ("", "bb", "###") or a number of fifths (positive for sharps, negative for flats)
 * @example
 * Key.majorTonicFromKeySignature("###"); // => "A"
 * Key.majorTonicFromKeySignature(-2); // => "Bb"
 * Key.majorTonicFromKeySignature(""); // => "C"
 */
export function majorTonicFromKeySignature(
  sig: string | number,
): string | null {
  if (typeof sig === "number") {
    return transposeFifths("C", sig);
  } else if (typeof sig === "string" && /^(b*|#*)$/.test(sig)) {
    return transposeFifths("C", accToAlt(sig));
  }
  return null;
}

/**
 * Analyse a chord in a key: every reading of what the chord does there,
 * ranked, the first being the default. Each reading has its numeral as the
 * books write it ("V7/ii", "subV7/I", "ii7/V", "bVIImaj7"), the chord's plain
 * numeral on the tonic (`degree`), its source, harmonic function ("T", "SD",
 * "D" or ""), the scale it comes from, the numeral it leads to (`target`),
 * whether the next chord goes there (`resolution`) and a chord scale chosen
 * by function. Returns `[]` for an invalid key or chord; a valid chord always
 * has at least one reading.
 *
 * The key is "C major", "A minor" or a tonic alone ("C", major). A minor key
 * has the chords of its natural, harmonic and melodic forms. A slash chord is
 * read without its bass. The readings, by source:
 *
 * - "diatonic": every note in a scale of the key, root on a degree.
 * - "secondary dominant": a dominant or major triad a fifth above a degree
 *   whose chord is major or minor, not the tonic ("A7" in C is "V7/ii").
 * - "tritone substitute": a dominant a half step above one of those degrees
 *   or the tonic ("Db7" in C is "subV7/I"); chord scale lydian dominant.
 * - "related ii": a m7 or m7b5 a fifth above a next chord that is a
 *   secondary dominant ("Am7" before "D7" in C is "ii7/V").
 * - "borrowed": in the parallel key (major or the minor forms), or in a
 *   parallel mode when nothing else reads the chord ("Fm7" in C is "iv7").
 * - "backdoor": a dominant a whole step below the tonic, before the tonic.
 * - "passing diminished": a dim7 a half step below a next chord on a degree
 *   ("C#o7" before "Dm7" is "viio7/ii"), or between two chords a whole step
 *   apart going down ("Em7 Ebo7 Dm7").
 * - "common-tone diminished": a dim7 on the root of the chord before or after.
 * - "chromatic": when nothing else matches.
 *
 * Ranking: readings the neighbours confirm first (the next chord on the
 * target, a related ii, a backdoor or diminished chord, a secondary dominant
 * after its related ii), then by source in the order above. The vi of a
 * major key before the V is "SD" instead of "T".
 *
 * @param key - the key, like "C major" or "A minor"
 * @param chord - the chord symbol, like "A7"
 * @param options - `previous` and `next`, the chords around it
 * @example
 * Key.analyzeChord("C major", "A7", { next: "Dm7" })[0].numeral; // => "V7/ii"
 * Key.analyzeChord("C major", "Bb7", { next: "C" }).map((r) => r.source); // => ["backdoor", "borrowed", "tritone substitute"]
 * Key.analyzeChord("C major", "Am7", { next: "D7" }).map((r) => r.numeral); // => ["ii7/V", "vi7"]
 * Key.analyzeChord("A minor", "E7")[0].scale; // => "A harmonic minor"
 */
export function analyzeChord(
  key: string,
  chord: string,
  options?: AnalyzeChordOptions,
): ChordReading[] {
  const forms = keyForms(key, MajorScale, minorKey);
  return forms ? analyze(forms, chord, options) : [];
}

/**
 * Get the chords a key borrows from its parallel scales (modal interchange),
 * as Pease lists them, with their numeral, the scale they come from and the
 * numerals of the key's chords they replace. In a major key (C):
 *
 * - from C minor: Dm7b5 (ii7b5) for ii7; Ebmaj7 (bIIImaj7) for IV or V7;
 *   Fm7 and Fm6 (iv7, iv6) for IV; Gm7 (v7) for V7; Abmaj7 (bVImaj7) and
 *   Bb7 (bVII7) for iv;
 * - from C phrygian: Dbmaj7 (bIImaj7) for iv;
 * - from C mixolydian: Bbmaj7 (bVIImaj7) for IV;
 * - from C lydian: Cmaj7#11 (Imaj7#11), a tonic alias.
 *
 * In a minor key, from the parallel major (Jazzology, and Pease's Ionian
 * into Dorian): Imaj7 for i (the Picardy 3rd, the most common), iim7 for
 * ii7b5, and IVmaj7 for IV7. It returns `[]` for an invalid key.
 *
 * @param key - a key name, like "C major" (or "C") or "A minor"
 * @example
 * Key.borrowedChords("C major")[0]; // => { chord: "Dm7b5", numeral: "ii7b5", from: "C minor", replaces: ["ii7"] }
 * Key.borrowedChords("C major").map((b) => b.chord); // => ["Dm7b5", "Ebmaj7", "Fm7", "Fm6", "Gm7", "Abmaj7", "Bb7", "Dbmaj7", "Bbmaj7", "Cmaj7#11"]
 * Key.borrowedChords("A minor").map((b) => b.chord); // => ["Amaj7", "Bm7", "Dmaj7"]
 */
export function borrowedChords(key: string): BorrowedChord[] {
  return borrowedChordsOf(key, { majorKey: MajorScale, minorKey });
}

/**
 * Get the substitutes of a chord in a key: `Chord.substitutes`, then the
 * key's own, each as `{ chords, kind }`:
 *
 * - "diatonic": the key's chords with the same harmonic function
 *   (`chordsHarmonicFunction`), triads for a triad and 7th chords otherwise:
 *   Em7 and Am7 for Cmaj7 in C, Dm7 for Fmaj7, Bm7b5 for G7. Only for a chord
 *   of the key: its root a degree and its notes in the scale (the natural
 *   minor's, in a minor key);
 * - "borrowed": the chords of `Key.borrowedChords` that replace the chord's
 *   numeral (by root, 3rd, and a dominant for "V7").
 *
 * The related ii of a dominant is an m7b5 when its target (a 4th up) is a
 * minor chord of the key, unless `minor` says otherwise: Bm7b5 for E7 in C.
 * `kinds` keeps only those kinds. It returns `[]` for an invalid key or a
 * chord without root.
 *
 * @param key - a key name, like "C major" (or "C") or "A minor"
 * @param chord - the chord symbol, like "G7"
 * @param options - `next`: the chord after; `kinds`; `minor`
 * @example
 * Key.substitutes("C major", "Fmaj7").map((s) => `${s.kind}: ${s.chords}`);
 * // => ["contained: Am", "diatonic: Dm7", "borrowed: Ebmaj7", "borrowed: Fm7", "borrowed: Fm6", "borrowed: Bbmaj7"]
 * Key.substitutes("C major", "E7", { kinds: ["related ii"] }); // => [{ chords: ["Bm7b5", "E7"], kind: "related ii" }]
 */
export function substitutes(
  key: string,
  chord: string,
  options: KeySubstitutesOptions = {},
): KeySubstitute[] {
  return keySubstitutes(key, chord, options, {
    majorKey: MajorScale,
    minorKey,
  });
}

/**
 * Get the chords two keys share (pivot chords, to modulate from one to the
 * other), with the numeral of each in both keys (as `Key.analyzeChord`
 * writes it). Triads by default, 7th chords with `sevenths`. A minor key has
 * the chords of its natural, harmonic and melodic forms. Chords match by
 * root and type, whatever their spelling, and are spelled as in the second
 * key, in the order of the first key's chords.
 *
 * With `chromatic`, then the chords of one key that have a functional
 * reading in the other: the first reading of `Key.analyzeChord` that isn't
 * "chromatic" or borrowed from a mode (borrowed from the parallel major or
 * minor counts). D7 is V7/V in C and V7 in G. The chords of the first key
 * come first, then the second's. `fromSource` and `toSource` say where each
 * reading comes from. It returns `[]` for an invalid key.
 *
 * @param from - a key name, like "C major" (or "C") or "A minor"
 * @param to - the other key
 * @param options - `sevenths`, `chromatic`
 * @example
 * Key.pivotChords("C major", "G major").map((p) => `${p.chord}: ${p.from} ${p.to}`); // => ["C: I IV", "Em: iii vi", "G: V I", "Am: vi ii"]
 * Key.pivotChords("C major", "G major", { sevenths: true }).map((p) => p.chord); // => ["Cmaj7", "Em7", "Am7"]
 * Key.pivotChords("C major", "G major", { chromatic: true }).slice(4).map((p) => `${p.chord}: ${p.from} ${p.to}`); // => ["Dm: ii v", "F: IV bVII", "D: V/V V"]
 */
export function pivotChords(
  from: string,
  to: string,
  options: PivotChordsOptions = {},
): PivotChord[] {
  return pivotChordsOf(from, to, options, {
    majorKey: MajorScale,
    minorKey,
    analyzeChord,
  });
}

/** @deprecated Use the named exports instead. */
export default { majorKey, majorTonicFromKeySignature, minorKey };
