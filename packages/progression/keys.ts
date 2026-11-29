import { get as getChord } from "@tonaljs/chord";
import { note } from "@tonaljs/pitch-note";

/** The options of `Progression.keys` and `Progression.keyAreas`. */
export type KeysOptions = {
  /** What changing key costs, in the scores of the table (default 4) */
  change?: number;
};

/**
 * A chord in time, as `Chart.chords` gives it: its symbol, its duration (in
 * quarter notes, `[n, d]` or a number) and the bar it starts in.
 */
export type KeyChord = {
  value: string;
  duration?: [number, number] | number;
  bar?: number;
};

/** A key area: its key and the chords in it, `start` to `end` (exclusive). */
export type KeyArea = { key: string; start: number; end: number };

// A chord's class for tonal centres: major (Δ), minor (-), minor tonic (m6,
// mMaj7: "-Δ"), dominant (7), sus dominant (7sus), half-diminished (ø),
// diminished (o), or other
function classOf(intervals: string[]): string {
  const has = (i: string) => intervals.includes(i);
  if (has("3m") && has("5d")) return has("7m") ? "ø" : "o";
  if (has("3m")) return has("7M") || (has("6M") && !has("7m")) ? "-Δ" : "-";
  if (has("3M")) {
    if (has("7m")) return "7";
    return has("5A") && !has("7M") ? "other" : "Δ";
  }
  if (has("4P") && has("7m")) return "7sus";
  return "other";
}

// What a chord can be in a key: a score by its degree from the tonic (in
// semitones) and its class. Missing pairs score -1; "other" chords score 0.
const MAJOR: Record<string, number> = {
  "0Δ": 3,
  "0-Δ": 1,
  "07": 3,
  "0-": 0.5,
  "1o": 1,
  "17": 1,
  "2-": 2,
  "2ø": 1,
  "27": 1,
  "27sus": 1,
  "3o": 1,
  "37": 0.5,
  "4-": 2,
  "47": 1,
  "4ø": 0.5,
  "5Δ": 2,
  "5-": 1,
  "57": 2.5,
  "5-Δ": 1,
  "6ø": 0.5,
  "6o": 0.5,
  "77": 3,
  "77sus": 2.5,
  "7Δ": 1,
  "7-": 0.5,
  "8Δ": 0.5,
  "87": 1,
  "9-": 2,
  "97": 1.5,
  "9ø": 0.5,
  "10Δ": 0.5,
  "107": 1,
  "11ø": 1,
  "11o": 1,
  "117": 0.5,
};
const MINOR: Record<string, number> = {
  "0-": 3,
  "0-Δ": 3,
  "0Δ": 1,
  "07": 0.5,
  "1Δ": 0.5,
  "17": 1,
  "2ø": 2.5,
  "2-": 1,
  "27": 1,
  "3Δ": 2,
  "37": 1,
  "5-": 2,
  "57": 1,
  "5Δ": 0.5,
  "77": 3,
  "77sus": 2,
  "7-": 1,
  "8Δ": 2,
  "87": 1,
  "9ø": 1,
  "10Δ": 1,
  "107": 1.5,
  "11o": 1.5,
  "117": 0.5,
};
// the bonus of a cadence for the key it lands in
const CADENCE = 2;

type Change = {
  root: number;
  cls: string;
  pc: string;
  // the duration in quarter notes (NaN if unknown); not the first of its bar
  duration: number;
  mid: boolean;
};

// keys: 0-11 major on that pitch class, 12-23 minor
// the tonic spelled as the chords spell it, or as most key signatures do
const MAJOR_TONICS = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];
const MINOR_TONICS = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "Bb",
  "B",
];
const keyName = (k: number, tonic?: string) =>
  k < 12
    ? `${tonic ?? MAJOR_TONICS[k]} major`
    : `${tonic ?? MINOR_TONICS[k - 12]} minor`;

function score(change: Change | null, key: number): number {
  if (!change || change.cls === "other") return 0;
  const table = key < 12 ? MAJOR : MINOR;
  const degree = (change.root - (key % 12) + 12) % 12;
  return table[`${degree}${change.cls}`] ?? -1;
}

const isDominant = (c: Change | null) =>
  !!c && (c.cls === "7" || c.cls === "7sus");
const isMinor = (c: Change | null) => !!c && (c.cls === "-" || c.cls === "ø");
// a minor chord followed by its dominant (a fourth up) is a ii
const isTwo = (a: Change | null, b: Change | null) =>
  isMinor(a) && isDominant(b) && b!.root === (a!.root + 5) % 12;

// the weight of a change: its duration against the song's median (at most
// 4 times), but a dominant 1 however long it lasts; 3/4 if it isn't the first
// chord of its bar. Without durations, 1
const MAX_WEIGHT = 4;
const MID_WEIGHT = 0.75;
function weights(changes: (Change | null)[]): number[] {
  const known = changes
    .filter((c) => c !== null && Number.isFinite(c.duration))
    .map((c) => c!.duration)
    .sort((a, b) => a - b);
  const median = known[known.length >> 1];
  return changes.map((c) => {
    if (!c) return 0;
    const long =
      median > 0 && Number.isFinite(c.duration) && !isDominant(c)
        ? Math.min(MAX_WEIGHT, c.duration / median)
        : 1;
    return c.mid ? long * MID_WEIGHT : long;
  });
}

const durationOf = (d: unknown): number => {
  const n = Array.isArray(d) ? Number(d[0]) / Number(d[1]) : Number(d);
  return d !== undefined && d !== null && Number.isFinite(n) && n > 0 ? n : NaN;
};

type Analysis = {
  changes: (Change | null)[];
  // the change of each chord
  changeOf: number[];
  // the key of each change (0-11 major, 12-23 minor) and its name
  path: number[];
  names: string[];
  // where a cadence lands
  landing: boolean[];
};

function analyse(
  chords: (string | KeyChord)[],
  options?: KeysOptions,
): Analysis | null {
  if (!Array.isArray(chords)) return null;
  const change = Number.isFinite(options?.change) ? Number(options!.change) : 4;

  // the chord changes, and the change of each chord
  const changes: (Change | null)[] = [];
  const changeOf: number[] = [];
  let lastBar: unknown = undefined;
  for (const item of chords) {
    const timed = typeof item === "object" && item !== null;
    const value = timed ? (item as KeyChord).value : item;
    const bar = timed ? (item as KeyChord).bar : undefined;
    const duration = timed ? durationOf((item as KeyChord).duration) : NaN;
    const mid = bar !== undefined && bar === lastBar;
    lastBar = bar;
    const chord = getChord(String(value));
    const root = note(chord.tonic ?? "");
    if (chord.empty || root.empty) {
      changes.push(null);
      changeOf.push(changes.length - 1);
      continue;
    }
    const c: Change = {
      root: root.chroma,
      cls: classOf(chord.intervals),
      pc: root.pc,
      duration,
      mid,
    };
    const last = changes[changes.length - 1];
    if (!last || last.root !== c.root || last.cls !== c.cls) changes.push(c);
    else last.duration += duration;
    changeOf.push(changes.length - 1);
  }
  const n = changes.length;
  if (!n) return null;
  const weight = weights(changes);

  // cadences
  const bonus = changes.map(() => new Array<number>(24).fill(0));
  const landing = changes.map(() => false);
  for (let i = 0; i + 1 < n; i++) {
    const [a, b] = [changes[i], changes[i + 1]];
    if (!a || !b || !isDominant(a) || b.root !== (a.root + 5) % 12) continue;
    if (b.cls !== "Δ" && b.cls !== "-" && b.cls !== "-Δ") continue;
    if (isTwo(b, changes[i + 2])) continue;
    const key = b.root + (b.cls === "Δ" ? 0 : 12);
    bonus[i][key] += CADENCE;
    bonus[i + 1][key] += CADENCE;
    landing[i + 1] = true;
    if (i > 0 && isTwo(changes[i - 1], a)) bonus[i - 1][key] += CADENCE;
  }

  // the best path through the keys
  const total = Array.from({ length: n }, () => new Array<number>(24).fill(0));
  const back = Array.from({ length: n }, () => new Array<number>(24).fill(0));
  const gain = (i: number, k: number) =>
    weight[i] * score(changes[i], k) + bonus[i][k];
  for (let k = 0; k < 24; k++) total[0][k] = gain(0, k);
  for (let i = 1; i < n; i++) {
    let best = 0;
    for (let k = 1; k < 24; k++)
      if (total[i - 1][k] > total[i - 1][best]) best = k;
    for (let k = 0; k < 24; k++) {
      const stay = total[i - 1][k];
      const move = total[i - 1][best] - change;
      total[i][k] = Math.max(stay, move) + gain(i, k);
      // on a tie, the chord stays in the key before (a pivot chord belongs
      // to the key it comes from)
      back[i][k] = stay > move ? k : best;
    }
  }
  const path = new Array<number>(n);
  let k = 0;
  for (let j = 1; j < 24; j++) if (total[n - 1][j] > total[n - 1][k]) k = j;
  for (let i = n - 1; i >= 0; i--) {
    path[i] = k;
    k = back[i][k];
  }
  // each run of a key spelled as a chord on its tonic spells it, if any
  const names = new Array<string>(n);
  for (let start = 0; start < n;) {
    let end = start;
    while (end + 1 < n && path[end + 1] === path[start]) end++;
    const key = path[start];
    const tonic = changes
      .slice(start, end + 1)
      .find((c) => c !== null && c.root === key % 12)?.pc;
    for (let i = start; i <= end; i++) names[i] = keyName(key, tonic);
    start = end + 1;
  }
  return { changes, changeOf, path, names, landing };
}

/**
 * Get the key of each chord of a progression: where it modulates, and where
 * it only borrows (a secondary dominant keeps the key it's in). It returns a
 * key name per chord, like "C major" or "A minor", and `""` for a symbol
 * that isn't a chord when no chord comes before it. The most common key of
 * a song is its reference key.
 *
 * The chords are symbols, or chords in time as `Chart.chords(chart)` gives
 * them (`{ value, duration, bar }`): then how long a chord lasts and where it
 * falls count too.
 *
 * The rules:
 *
 * - Each chord scores each of the 24 keys by what it can be in it: its degree
 *   from the tonic and its class (major, minor, a minor tonic as m6 or mMaj7,
 *   dominant, sus dominant, half-diminished, diminished). In a major key, I,
 *   I7 and V7 3, IV7 2.5 (I7 and IV7 as in the blues), ii, iii, vi and IV 2,
 *   VI7 1.5, other secondary dominants and borrowed chords 0.5 to 1; in a
 *   minor key, i 3, V7 3, iiø 2.5, bIII, bVI and iv 2.
 *   A chord the key can't explain scores -1 (the README has the table).
 * - With durations, a chord's score is weighted by its duration against the
 *   song's median duration (at most 4 times), but a dominant's isn't (it's
 *   tension however long it lasts); and a chord that isn't the first of its
 *   bar weighs 3/4. Symbols alone all weigh 1.
 * - A cadence (a dominant resolving down a fifth to a major or minor chord)
 *   adds 2 to the key it lands in, on the dominant, the landing and the ii
 *   before, unless the landing is a ii itself (a minor chord followed by
 *   its dominant).
 * - Changing key costs `change` (4): the keys are the path with the highest
 *   total score, so a lone secondary dominant stays in its key and a cadence
 *   elsewhere moves. On a tie, a chord stays in the key before (a pivot
 *   chord belongs to the key it comes from; `Progression.keyAreas` puts it
 *   in both).
 * - A key is spelled as a chord on its tonic spells it (Gbmaj7 gives
 *   "Gb major"), or else with flats for majors (Db, Gb, Ab) and the usual
 *   minors (C#, F#, G#).
 * - A chord repeated right after itself counts once (with their durations
 *   added); a symbol that isn't a chord takes the key of the chord before.
 *
 * It's a model of functional harmony: modal tunes, with no cadences, aren't
 * read well, and a ii–V to the IV reads as a move to the IV key.
 *
 * @param chords - chord symbols, or chords in time as `Chart.chords(chart)` gives them
 * @param options - `change`: what changing key costs (4)
 * @returns the key of each chord
 * @example
 * Progression.keys(["Cmaj7", "A7", "Dm7", "G7", "Cmaj7"]); // => ["C major", "C major", "C major", "C major", "C major"]
 * Progression.keys(["Cm7", "F7", "Bbmaj7", "Ebmaj7", "Am7b5", "D7", "Gm6"]); // => ["Bb major", "Bb major", "Bb major", "Bb major", "G minor", "G minor", "G minor"]
 */
export function keys(
  chords: (string | KeyChord)[],
  options?: KeysOptions,
): string[] {
  const a = analyse(chords, options);
  if (!a) return [];
  // a run of non-chords at the start has no key
  const firstChord = a.changes.findIndex((c) => c !== null);
  return a.changeOf.map((c) =>
    firstChord < 0 || c < firstChord ? "" : a.names[c],
  );
}

// the score a pivot chord needs in both keys
const PIVOT = 2;

/**
 * Get the key areas of a progression: each key with the chords in it, from
 * `start` to `end` (exclusive, indexes of `chords`), as `Progression.keys`
 * reads them. Where it modulates through a pivot chord, a chord that belongs
 * to both keys, the two areas overlap on it. It returns `[]` if there are no
 * chords.
 *
 * At each change of key, the chords next to it (walking back from the
 * change, then forward) that score 2 or more in both keys (I, I7, V7, IV7,
 * ii, iii, IV, vi in a major key; i, V7, iiø, bIII, iv, bVI in a minor key)
 * are pivots, except a chord a cadence lands on, which belongs to its key.
 * A modulation straight into a cadence, with no chord in common, has none.
 *
 * @param chords - chord symbols, or chords in time as `Chart.chords(chart)` gives them
 * @param options - `change`: what changing key costs (4)
 * @returns the key areas, in order
 * @example
 * Progression.keyAreas(["Cm7", "F7", "Bbmaj7", "Ebmaj7", "Am7b5", "D7", "Gm6"]); // => [{ key: "Bb major", start: 0, end: 4 }, { key: "G minor", start: 3, end: 7 }]
 * Progression.keyAreas(["Cmaj7", "Am7", "Dm7", "G7", "Cmaj7", "Em7", "A7", "Dmaj7"]); // => [{ key: "C major", start: 0, end: 6 }, { key: "D major", start: 5, end: 8 }]
 */
export function keyAreas(
  chords: (string | KeyChord)[],
  options?: KeysOptions,
): KeyArea[] {
  const a = analyse(chords, options);
  if (!a) return [];
  const { changes, changeOf, path, names, landing } = a;
  const n = changes.length;
  const first = changes.findIndex((c) => c !== null);
  if (first < 0) return [];
  // the runs of a key, in changes, from the first chord
  const runs: { key: number; start: number; end: number }[] = [];
  for (let i = first; i < n; i++) {
    const last = runs[runs.length - 1];
    if (last && last.key === path[i]) last.end = i + 1;
    else runs.push({ key: path[i], start: i, end: i + 1 });
  }
  const fits = (i: number, key: number) =>
    changes[i] !== null && !landing[i] && score(changes[i], key) >= PIVOT;
  const areas = runs.map((r) => ({ ...r, name: names[r.start] }));
  for (let j = 1; j < runs.length; j++) {
    const [before, after] = [runs[j - 1], runs[j]];
    // back from the change: chords of the key before in the new key too
    let start = after.start;
    while (
      start - 1 >= before.start &&
      fits(start - 1, after.key) &&
      fits(start - 1, before.key)
    )
      start--;
    // else forward: chords of the new key in the key before too
    let end = before.end;
    while (
      start === after.start &&
      end < after.end &&
      fits(end, before.key) &&
      fits(end, after.key)
    )
      end++;
    areas[j].start = start;
    areas[j - 1].end = end;
  }
  // from changes to chords
  const startOf = (c: number) => changeOf.indexOf(c);
  const endOf = (c: number) => (c >= n ? chords.length : changeOf.indexOf(c));
  return areas.map((r) => ({
    key: r.name,
    start: startOf(r.start),
    end: endOf(r.end),
  }));
}
