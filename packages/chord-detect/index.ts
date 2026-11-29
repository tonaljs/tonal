import { all, ChordType, get as getChordType } from "@tonaljs/chord-type";
import { modes } from "@tonaljs/pcset";
import { transpose } from "@tonaljs/pitch-distance";
import { interval } from "@tonaljs/pitch-interval";
import { note } from "@tonaljs/pitch-note";

interface FoundChord {
  readonly weight: number;
  readonly name: string;
}

const namedSet = (notes: string[]) => {
  const pcToName = notes.reduce<Record<number, string>>((record, n) => {
    const chroma = note(n).chroma;
    if (chroma !== undefined) {
      record[chroma] = record[chroma] || note(n).name;
    }
    return record;
  }, {});

  return (chroma: number) => pcToName[chroma];
};

// The intervals of a chord type within an octave ("13m" is "6m")
const simpleIntervals = (chordType: ChordType): string[] =>
  chordType.intervals.map((name) => {
    const ivl = interval(name);
    return `${((ivl.simple - 1) % 7) + 1}${ivl.q}`;
  });

/**
 * A chord type that is rarely the name of its notes, adapted from sharp11's
 * "reasonable" test:
 *
 * - No perfect fifth, unless the name states an altered one (a diminished
 *   fifth with a minor third or a seventh, an augmented fifth without a minor
 *   third) or it's a dominant chord without its fifth (C7no5, C7b13).
 *   E G C is C/E, not Em#5; C F Bb Eb is F7sus4/C, not Cquartal.
 * - A fifth, a minor third and a minor sixth: E G B C is Cmaj7/E, not Emb6.
 * - A sixth with an added fourth and no seventh.
 * - A diminished seventh with a major seventh: C Eb Gb A B is B7b9/C, not
 *   Co7M7.
 */
const isUnusual = (chordType: ChordType): boolean => {
  const ivls = simpleIntervals(chordType);
  const has = (ivl: string) => ivls.includes(ivl);
  const third = has("3M") || has("3m");
  const seventh = has("7M") || has("7m");
  const alteredFifth =
    (has("5d") && (has("3m") || seventh)) || (has("5A") && !has("3m"));
  const dominant = has("3M") && has("7m");
  return (
    (!has("5P") && !alteredFifth && !dominant) ||
    ((has("5P") || has("5d")) && has("3m") && has("6m")) ||
    (third && !seventh && has("6M") && has("4P")) ||
    (has("5d") && has("6M") && has("7M"))
  );
};

type DetectOptions = {
  /** Name chords whose fifth is missing as if they had it, without `no5` */
  assumePerfectFifth: boolean;
  /**
   * Find chords with a third and a seventh whose perfect fifth is missing,
   * named with `no5` (C E B is `Cmaj7no5`). `true` by default.
   */
  missingFifth: boolean;
  /** Chord types to leave out, by name or alias: `["quartal", "m#5"]` */
  exclude: string[];
  /**
   * Name notes over the bass that no chord type has as a chord type plus
   * tensions (C Eb G Bb Db is `Cm7b9`). `true` by default.
   */
  compose: boolean;
};
/**
 * Find the chord symbols that have the notes of a list, best first. It
 * returns `[]` if no chord matches or no note is valid.
 *
 * The first note is the bass, or the lowest note if every note has an octave.
 * Names over the bass come first, then a chord type with one tension over the
 * bass (`"Cm7b9"`), then inversions (`"CM/E"`), then a chord type with more
 * tensions, or a diminished, sixth or augmented chord with a tension, over the
 * bass (`"C7sus4#9b13"`, `"Edim7b13"` after `"C7b9/E"`), then chords without their fifth
 * (`"Cmaj7no5"`), then unusual readings (Em#5 for E G C).
 * Among names with the same notes and root, the one whose intervals spell the
 * given notes comes first.
 *
 * A chord with a third and a seventh can miss its perfect fifth: when the
 * notes over a root have no name of their own, they're named after the chord
 * with the fifth added, with `no5`. Every name parses back with `Chord.get`.
 *
 * When the notes over the bass have no chord type, they're named as a chord
 * type plus tensions, the way `Chord.get` reads them: the chord type with a
 * third (or a suspension) and a sixth or seventh that has the most of the
 * notes, then the others as `b9`, `#9`, `#11`, `b13` and, in parentheses,
 * `9`, `11`, `13` (C Eb G Bb Db is `Cm7b9`, C E G Bb F# A is `C7#11(13)`),
 * all in parentheses when running them on would read as another chord type
 * (`C9(b13)`, since `9b13` has no fifth). Every note left must be one of
 * those tensions, and an altered tension can't be there with the natural one
 * of its degree (`b9` and `9`); chord types with an added tone (`7add6`)
 * aren't used. The names of chord types keep their order among themselves.
 *
 * Options: `assumePerfectFifth` names those chords without `no5`,
 * `missingFifth: false` leaves them out, `compose: false` leaves out chord
 * types with tensions, and `exclude` is a list of chord type names or symbols
 * to leave out.
 *
 * @example
 * Chord.detect(["D", "F#", "A", "C"]); // => ["D7"]
 * Chord.detect(["E4", "G4", "C5"]); // => ["CM/E", "Em#5"]
 * Chord.detect(["C", "Eb", "G", "Bb", "Db"]); // => ["Cm7b9", "Eb7add6/C"]
 * Chord.detect(["C", "Eb", "G", "B", "D", "F#"]); // => ["CmM9#11"]
 * Chord.detect(["C", "E", "B"]); // => ["Cmaj7no5"]
 * Chord.detect(["C", "E", "B"], { assumePerfectFifth: true }); // => ["Cmaj7"]
 * Chord.detect(["C", "F", "Bb", "Eb"], { exclude: ["quartal"] }); // => ["F7sus4/C", "Bbsus24/C", "Cm7add11no5"]
 */
export function detect(
  source: string[],
  options: Partial<DetectOptions> = {},
): string[] {
  if (!Array.isArray(source)) return [];
  const valid = source.map((n) => note(n)).filter((n) => !n.empty);
  if (valid.length === 0) {
    return [];
  }
  // With octaves, the lowest note is the bass, whatever the order
  const withOctaves = valid.every((n) => n.oct !== undefined);
  const lowest = withOctaves
    ? valid.reduce((low, n, i) => (n.height < valid[low].height ? i : low), 0)
    : 0;
  const notes = [valid[lowest], ...valid.filter((_, i) => i !== lowest)].map(
    (n) => n.pc,
  );

  const found: FoundChord[] = findMatches(notes, 1, options);

  return found
    .filter((chord) => chord.weight)
    .sort((a, b) => b.weight - a.weight)
    .map((chord) => chord.name);
}

/* tslint:disable:no-bitwise */
const BITMASK = {
  // 3m 000100000000
  // 3M 000010000000
  anyThirds: 384,
  // 5P 000000010000
  perfectFifth: 16,
  // 5d 000000100000
  // 5A 000000001000
  nonPerfectFifths: 40,
  anySeventh: 3,
};

const testChromaNumber = (bitmask: number) => (chromaNumber: number) =>
  Boolean(chromaNumber & bitmask);
const hasAnyThird = testChromaNumber(BITMASK.anyThirds);
const hasPerfectFifth = testChromaNumber(BITMASK.perfectFifth);
const hasAnySeventh = testChromaNumber(BITMASK.anySeventh);
const hasNonPerfectFifth = testChromaNumber(BITMASK.nonPerfectFifths);

function hasAnyThirdAndPerfectFifthAndAnySeventh(chordType: ChordType) {
  const chromaNumber = parseInt(chordType.chroma, 2);
  return (
    hasAnyThird(chromaNumber) &&
    hasPerfectFifth(chromaNumber) &&
    hasAnySeventh(chromaNumber)
  );
}

function withPerfectFifth(chroma: string): string {
  const chromaNumber = parseInt(chroma, 2);
  return hasNonPerfectFifth(chromaNumber)
    ? chroma
    : (chromaNumber | 16).toString(2);
}

function addPerfectFifth(chroma: string): string {
  return (parseInt(chroma, 2) | 16).toString(2);
}

/* tslint:enable:no-bitwise */

// A reading without its perfect fifth goes after the inversions that have
// every note, and before the unusual readings
const NO_FIFTH = 0.4;
// A chord type with tensions over the bass: with one tension on a chord of one
// root (Cm7b9) it goes before the inversions, since the bass is the root by
// default; with more tensions (C7sus4#9b13), or on a chord that is usually an
// inversion of another (see `isRootless`), after the inversions that have
// every note (Fm11/C, C7b9/E), and before the readings without a fifth and the
// unusual ones
const COMPOSED_ONE = 0.6;
const COMPOSED_MORE = 0.45;

// Chords that are usually read as another chord's inversion or upper notes:
// the diminished seventh (the 7b9 without its root: E G Bb Db C is C7b9/E),
// sixth chords (C Eb G A is Am7b5/C) and augmented ones (C E G# is also E+/C)
function isRootless(chordType: ChordType): boolean {
  const ivls = simpleIntervals(chordType);
  const has = (ivl: string) => ivls.includes(ivl);
  const seventh = has("7M") || has("7m");
  return has("7d") || has("5A") || (has("6M") && !seventh);
}

// The tensions a chord type can add, by semitones over the root: altered ones
// are written bare (C7b9), natural ones in parentheses (C7(13)), as
// `Chord.get` reads them
const TENSIONS: [number, string][] = [
  [1, "b9"],
  [2, "9"],
  [3, "#9"],
  [5, "11"],
  [6, "#11"],
  [8, "b13"],
  [9, "13"],
];
const NATURAL = ["9", "11", "13"];
// An altered tension is written instead of the natural one of its degree
// (`b9` replaces `9`), so a chord can't name both: the degree of each tension
// and whether it's natural
const DEGREE: Record<number, [number, boolean]> = {
  1: [9, false],
  2: [9, true],
  3: [9, false],
  5: [11, true],
  6: [11, false],
  8: [13, false],
  9: [13, true],
};

// A chord type that can take tensions: a third (or a suspension) and a
// seventh (or a sixth), not an added-tone type (C7add6#11 is C7#11(13)), not
// an unusual reading
function isComposable(chordType: ChordType): boolean {
  if (chordType.aliases.some((alias) => alias.includes("add"))) return false;
  const ivls = simpleIntervals(chordType);
  const has = (ivl: string) => ivls.includes(ivl);
  const third = has("3M") || has("3m") || has("4P") || has("2M");
  const seventh = has("7M") || has("7m") || has("7d") || has("6M");
  return third && seventh && !isUnusual(chordType);
}

// The name of a chroma over a root as a chord type plus tensions, or
// undefined. The chord type with the most notes wins, then the one with fewer
// tensions in parentheses (C9b13, not C7b6(9)), then the first listed
function composedName(
  mode: string,
  isExcluded: (chordType: ChordType) => boolean,
): { name: string; tensions: number; rootless: boolean } | undefined {
  const notes = parseInt(mode, 2);
  const size = (chordType: ChordType) => chordType.chroma.split("1").length - 1;
  let best:
    | {
        name: string;
        size: number;
        natural: number;
        tensions: number;
        rootless: boolean;
      }
    | undefined;
  for (const chordType of all()) {
    if (isExcluded(chordType) || !isComposable(chordType)) continue;
    const chroma = parseInt(chordType.chroma, 2);
    if ((chroma & notes) !== chroma || chroma === notes) continue;
    const tensions = tensionsOver(notes, chordType);
    if (tensions === undefined) continue;
    const candidate = {
      name: written(chordType.aliases[0], tensions),
      size: size(chordType),
      natural: tensions.natural.length,
      tensions: tensions.all.length,
      rootless: isRootless(chordType),
    };
    if (
      !best ||
      candidate.size > best.size ||
      (candidate.size === best.size && candidate.natural < best.natural)
    ) {
      best = candidate;
    }
  }
  return (
    best && {
      name: best.name,
      tensions: best.tensions,
      rootless: best.rootless,
    }
  );
}

// A chord type and its tensions as `Chord.get` reads them: altered tensions
// run on (C7b9) and natural ones in parentheses (C7(13)); all in parentheses
// when running them on would start another chord type (C9(b13), since 9b13
// is a chord type without a fifth)
function written(
  alias: string,
  tensions: { altered: string[]; natural: string[]; all: string[] },
): string {
  const runOn = alias + tensions.altered.join("");
  const ambiguous = Array.from(
    { length: runOn.length - alias.length },
    (_, i) => runOn.slice(0, alias.length + i + 1),
  ).some((prefix) => !getChordType(prefix).empty);
  if (ambiguous) {
    return `${alias}(${tensions.all.join(",")})`;
  }
  const natural = tensions.natural.length
    ? `(${tensions.natural.join(",")})`
    : "";
  return runOn + natural;
}

// The notes that aren't in the base, as tensions (altered ones bare, natural
// ones apart), or undefined if one isn't a tension or a degree would be both
// natural and altered
function tensionsOver(
  notes: number,
  base: ChordType,
): { altered: string[]; natural: string[]; all: string[] } | undefined {
  const chroma = parseInt(base.chroma, 2);
  const altered: string[] = [];
  const natural: string[] = [];
  const tensions: string[] = [];
  // the degrees of the base's own tensions, and of the ones added
  const degrees: [number, boolean][] = base.intervals
    .map((ivl) => interval(ivl))
    .filter((ivl) => ivl.num >= 9)
    .map((ivl) => DEGREE[ivl.chroma])
    .filter((degree) => degree !== undefined);
  for (let semitones = 1; semitones < 12; semitones++) {
    const bit = 1 << (11 - semitones);
    if (!(notes & bit) || chroma & bit) continue;
    const tension = TENSIONS.find(([st]) => st === semitones);
    if (!tension) return undefined;
    degrees.push(DEGREE[semitones]);
    (NATURAL.includes(tension[1]) ? natural : altered).push(tension[1]);
    tensions.push(tension[1]);
  }
  const both = degrees.some(
    ([degree, isNatural]) =>
      isNatural && degrees.some(([d, n]) => d === degree && !n),
  );
  if (both) return undefined;
  return { altered, natural, all: tensions };
}

type FindMatchesOptions = DetectOptions;
function findMatches(
  notes: string[],
  weight: number,
  options: Partial<FindMatchesOptions>,
): FoundChord[] {
  const tonic = notes[0];
  const tonicChroma = note(tonic).chroma;
  const noteName = namedSet(notes);
  // we need to test all chromas to get the correct baseNote
  const allModes = modes(notes, false);

  const exclude = options.exclude ?? [];
  const isExcluded = (chordType: ChordType) =>
    exclude.some((t) => t === chordType.name || chordType.aliases.includes(t));

  const found: FoundChord[] = [];
  const add = (
    chordTypes: ChordType[],
    index: number,
    readingWeight: number,
    suffix = "",
  ) => {
    // Types with the same notes but other spellings: the type that spells
    // more of the given notes goes first (Eb G B D is Ebmaj7#5, not EbM7b6)
    const baseNote = noteName(index);
    const spelled = (chordType: ChordType) =>
      chordType.intervals.filter((ivl) =>
        notes.includes(transpose(baseNote, ivl)),
      ).length;
    chordTypes.sort((a, b) => spelled(b) - spelled(a));

    // Unusual readings go after the others, inversions included, unless the
    // same notes over the same root have a usual name too
    const rarity = chordTypes.every(isUnusual) ? 0.1 : 1;

    chordTypes.forEach((chordType) => {
      const chordName = chordType.aliases[0] + suffix;
      const isInversion = index !== tonicChroma;
      if (isInversion) {
        found.push({
          weight: 0.5 * rarity * readingWeight,
          name: `${baseNote}${chordName}/${tonic}`,
        });
      } else {
        found.push({
          weight: rarity * readingWeight,
          name: `${baseNote}${chordName}`,
        });
      }
    });
  };

  allModes.forEach((mode, index) => {
    const modeWithPerfectFifth =
      options.assumePerfectFifth && withPerfectFifth(mode);
    // some chords could have the same chroma but different interval spelling
    const chordTypes = all().filter((chordType) => {
      if (isExcluded(chordType)) return false;
      if (
        options.assumePerfectFifth &&
        hasAnyThirdAndPerfectFifthAndAnySeventh(chordType)
      ) {
        return chordType.chroma === modeWithPerfectFifth;
      }
      return chordType.chroma === mode;
    });

    add(chordTypes, index, weight);

    // A chord with a third and a seventh is often played without its perfect
    // fifth: C E B is Cmaj7no5. Notes with a name of their own keep it
    let withoutFifthCount = 0;
    if (
      options.missingFifth !== false &&
      !options.assumePerfectFifth &&
      chordTypes.length === 0
    ) {
      const fifth = addPerfectFifth(mode);
      const withoutFifth = all().filter(
        (chordType) =>
          !isExcluded(chordType) &&
          hasAnyThirdAndPerfectFifthAndAnySeventh(chordType) &&
          chordType.chroma === fifth,
      );
      add(withoutFifth, index, NO_FIFTH * weight, "no5");
      withoutFifthCount = withoutFifth.length;
    }

    // Notes with no chord type over the bass: a chord type plus tensions
    if (
      options.compose !== false &&
      index === tonicChroma &&
      chordTypes.length === 0 &&
      withoutFifthCount === 0
    ) {
      const composed = composedName(mode, isExcluded);
      if (composed) {
        const reading =
          composed.tensions === 1 && !composed.rootless
            ? COMPOSED_ONE
            : COMPOSED_MORE;
        found.push({
          weight: reading * weight,
          name: `${tonic}${composed.name}`,
        });
      }
    }
  });

  return found;
}

/** @deprecated */
export default { detect };
