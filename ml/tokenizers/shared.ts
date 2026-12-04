import { type BeatMap, fromTempos, toSeconds } from "@tonaljs/beat-map";
import { type Fraction, type TimeValue, fraction } from "@tonaljs/time";

/** 120 quarter notes a minute: the beat map when none is given */
export const DEFAULT_BEAT_MAP: BeatMap = fromTempos([
  { position: 0, qpm: 120 },
]);

/** A beat map that can turn positions to seconds, or the default one */
export function beatMapOf(map: BeatMap | undefined): BeatMap {
  return Array.isArray(map) && map.length >= 2 ? map : DEFAULT_BEAT_MAP;
}

/** A time value as a fraction, or null */
export function frac(value: TimeValue | undefined): Fraction | null {
  return value === undefined ? null : fraction(value);
}

/** round(f × n), half up, exact */
export function roundAt([a, b]: Fraction, n: number): number {
  return Math.floor((2 * a * n + b) / (2 * b));
}

/** trunc(f × n), exact */
export function truncAt([a, b]: Fraction, n: number): number {
  return Math.trunc((a * n) / b);
}

/** A number of ticks at a number of ticks per quarter note, reduced */
export function ratio(ticks: number, tpq: number): Fraction {
  const g = gcd(Math.abs(ticks), tpq) || 1;
  return [ticks / g, tpq / g];
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Python's round() and numpy's rint(): half to even */
export function rint(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

/** The seconds of a position on a beat map (null if it isn't a position) */
export function seconds(map: BeatMap, position: TimeValue): number | null {
  return toSeconds(map, position);
}

/** An array of integers from a to b, both included */
export function range(a: number, b: number): number[] {
  return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
}

/** The index of the nearest value of a sorted array, ties to the upper one */
export function nearestIndex(sorted: number[], v: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (sorted[m] < v) lo = m + 1;
    else hi = m;
  }
  if (
    lo === sorted.length ||
    (lo > 0 && Math.abs(v - sorted[lo - 1]) < Math.abs(v - sorted[lo]))
  )
    lo -= 1;
  return lo;
}

export const isNumber = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x);
