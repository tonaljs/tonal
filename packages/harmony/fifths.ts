// Notes on the line of fifths (C 0, G 1, F -1, F# 6, Bb -2): a pitch class
// can be spelled at positions 12 apart (Bb -2 or A# 10).
import { note } from "@tonaljs/pitch-note";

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

export const mod = (n: number, m: number) => ((n % m) + m) % m;

/** The position of a pitch class (0..11) in the window of 12 fifths from `lo`. */
export const inWindow = (chroma: number, lo: number) =>
  lo + mod(mod(7 * chroma, 12) - lo, 12);

/** A pitch class name from a position ("Bb" from -2). */
export function pcOf(fifths: number): string {
  const alt = Math.floor((fifths + 1) / 7);
  return (
    LETTERS[mod(fifths + 1, 7)] + (alt < 0 ? "b".repeat(-alt) : "#".repeat(alt))
  );
}

/** A note name from a position and a midi number ("Cb5" from -7 and 71). */
export function nameOf(fifths: number, midi: number): string {
  const letter = LETTERS[mod(fifths + 1, 7)];
  const alt = Math.floor((fifths + 1) / 7);
  return pcOf(fifths) + ((midi - SEMITONES[letter] - alt) / 12 - 1);
}

/** A key: its tonic's position and its mode. */
export type KeyAt = { tonic: number; minor: boolean };

/** Read a key name: "Eb major", "c# minor", or a tonic alone (major). */
export function readKey(name: unknown): KeyAt | null {
  if (typeof name !== "string") return null;
  const m = /^\s*(\S+?)(?:\s+(major|minor))?\s*$/i.exec(name);
  if (!m) return null;
  const tonic = note(m[1]);
  if (tonic.empty || tonic.oct !== undefined) return null;
  return {
    tonic: tonic.coord[0],
    minor: m[2] !== undefined && m[2].toLowerCase() === "minor",
  };
}

/** A key's name: "Eb major". */
export const keyName = (k: KeyAt) =>
  `${pcOf(k.tonic)} ${k.minor ? "minor" : "major"}`;

/**
 * The lowest position of a key's window: major from the flat 6th to the
 * sharp 1st, minor from the flat 2nd to the sharp 4th.
 */
export const windowOf = (k: KeyAt) => k.tonic + (k.minor ? -5 : -4);

// the scale degrees from the tonic: major, and minor's natural, harmonic
// and melodic scales together (the raised 6th and 7th)
const MAJOR = new Set([-1, 0, 1, 2, 3, 4, 5]);
const MINOR = new Set([-4, -3, -2, -1, 0, 1, 2, 3, 5]);

/** Whether a position is a note of the key's scale. */
export const isDiatonic = (fifths: number, k: KeyAt) =>
  (k.minor ? MINOR : MAJOR).has(fifths - k.tonic);

/**
 * Spell keys over time as a whole: each key's tonic can move by 12 fifths
 * (F# major or Gb major). The spellings, by Viterbi, minimise the accidentals
 * of each key's signature times its duration (quarter notes), plus `move`
 * times how far each key change goes on the line of fifths. A short key
 * stays near the keys around it (Gb major inside Db major), a long one takes
 * the fewer accidentals. Returns the tonics.
 */
export function respellKeys(
  keys: (KeyAt & { duration: number })[],
  move = 32,
): number[] {
  if (!keys.length) return [];
  const M = [-12, 0, 12];
  const sig = (k: KeyAt, m: number) => k.tonic + m - (k.minor ? 3 : 0);
  const len = (d: number) => (Number.isFinite(d) ? Math.min(d, 1e6) : 1e6);
  let cost = M.map((m) => Math.abs(sig(keys[0], m)) * len(keys[0].duration));
  const back: number[][] = [];
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    const next: number[] = [];
    const ptr: number[] = [];
    M.forEach((m, a) => {
      let best = Infinity;
      let arg = 0;
      M.forEach((pm, b) => {
        const c = cost[b] + move * Math.abs(sig(k, m) - sig(keys[i - 1], pm));
        if (c < best) {
          best = c;
          arg = b;
        }
      });
      next[a] = best + Math.abs(sig(k, m)) * len(k.duration);
      ptr[a] = arg;
    });
    back.push(ptr);
    cost = next;
  }
  let a = cost.indexOf(Math.min(...cost));
  const out = new Array<number>(keys.length);
  for (let i = keys.length - 1; i >= 0; i--) {
    out[i] = keys[i].tonic + M[a];
    if (i > 0) a = back[i - 1][a];
  }
  return out;
}
