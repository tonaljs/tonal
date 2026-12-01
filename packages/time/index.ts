import { get as getDuration } from "@tonaljs/duration-value";
import {
  get as getTimeSignature,
  TimeSignatureLiteral,
} from "@tonaljs/time-signature";

/**
 * An exact time value in quarter notes, as `[numerator, denominator]`: a
 * quarter note is `[1, 1]`, a dotted quarter `[3, 2]`, a triplet eighth
 * `[1, 3]`, a 4/4 bar `[4, 1]`. Always reduced, with a positive denominator.
 */
export type Fraction = [n: number, d: number];

/**
 * A time value as input: a fraction (`[3, 2]`), an exact number (`1.5`) or a
 * string (`"3/2"`, `"1.5"`). Numbers must be multiples of 1/1024, so `0.1`
 * and `1 / 3` aren't accepted: write `[1, 3]` or `"1/3"`.
 */
export type TimeValue = Fraction | number | string;

/**
 * A meter, in quarter notes: the length of its bar, of the beat that
 * `"bar:beat"` counts (the lower note) and of each of its pulses (the groups
 * it's felt in).
 */
export type Meter = {
  empty: boolean;
  name: string;
  bar: Fraction;
  beat: Fraction;
  pulses: Fraction[];
};

const NO_METER: Meter = {
  empty: true,
  name: "",
  bar: [0, 1],
  beat: [0, 1],
  pulses: [],
};

function gcd(a: number, b: number): number {
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return Math.abs(a);
}

// The fast path: an array that is already a reduced fraction (safe integers,
// a positive denominator, no common factor, and not -0) is used as it is,
// without a copy
function isReduced(value: unknown): value is Fraction {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const [n, d] = value;
  return (
    Number.isSafeInteger(n) &&
    Number.isSafeInteger(d) &&
    d > 0 &&
    (n === 0 ? d === 1 && !Object.is(n, -0) : gcd(n, d) === 1)
  );
}

// The terms of a fraction with a positive denominator, not reduced, for the
// arithmetic that reduces its result anyway: an array of two safe integers
// skips the gcd; anything else goes through frac()
function terms(value: TimeValue): Fraction | null {
  if (Array.isArray(value) && value.length === 2) {
    const [n, d] = value;
    if (Number.isSafeInteger(n) && Number.isSafeInteger(d) && d !== 0) {
      return d > 0 ? value : [-n, -d];
    }
  }
  return frac(value);
}

// The sign of a - b from the cross products of two arrays, without reducing
// them, or null when they aren't both arrays of safe integers or a product
// isn't exact
function cross(a: TimeValue, b: TimeValue): number | null {
  if (!Array.isArray(a) || !Array.isArray(b)) return null;
  if (a.length !== 2 || b.length !== 2) return null;
  const [an, ad] = a;
  const [bn, bd] = b;
  if (
    !Number.isSafeInteger(an) ||
    !Number.isSafeInteger(ad) ||
    !Number.isSafeInteger(bn) ||
    !Number.isSafeInteger(bd) ||
    ad === 0 ||
    bd === 0
  ) {
    return null;
  }
  const l = an * bd;
  const r = bn * ad;
  if (!Number.isSafeInteger(l) || !Number.isSafeInteger(r)) return null;
  return Math.sign(l - r) * Math.sign(ad) * Math.sign(bd) + 0;
}

// x + y, or null if a product isn't exact (an inexact product could still
// sum to a safe integer)
function addTerms(x: Fraction | null, y: Fraction | null): Fraction | null {
  if (!x || !y) return null;
  const p = x[0] * y[1];
  const q = y[0] * x[1];
  if (!Number.isSafeInteger(p) || !Number.isSafeInteger(q)) return null;
  return reduce(p + q, x[1] * y[1]);
}

// x * y; its terms are checked by reduce()
function mulTerms(x: Fraction | null, y: Fraction | null): Fraction | null {
  return x && y ? reduce(x[0] * y[0], x[1] * y[1]) : null;
}

function invert(x: Fraction | null): Fraction | null {
  return x && [x[1], x[0]];
}

// A reduced fraction with a positive denominator, or null if it isn't one or
// its terms aren't safe integers
function reduce(n: number, d: number): Fraction | null {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0) {
    return null;
  }
  const g = gcd(n, d) || 1;
  const sign = d < 0 ? -1 : 1;
  return [(sign * n) / g + 0, (sign * d) / g];
}

// numbers are accepted when they are multiples of 1/1024
const GRID = 1024;

function fromNumber(value: number): Fraction | null {
  if (!Number.isFinite(value)) return null;
  const scaled = value * GRID;
  return Number.isInteger(scaled) ? reduce(scaled, GRID) : null;
}

const FRACTION_STRING = /^(-?\d+)\/(\d+)$/;
const NUMBER_STRING = /^-?\d+(\.\d+)?$/;

/**
 * Get a time value as a reduced fraction of quarter notes, or `null` if it
 * isn't valid. It takes a fraction (`[2, 4]`), an exact number (`1.5`: a
 * multiple of 1/1024) or a string (`"3/2"`, `"1.5"`). Numbers that aren't
 * exact, like `0.1` or `1 / 3`, give `null`: write `[1, 3]` or `"1/3"`.
 *
 * @param value - the time value
 * @returns the reduced fraction, or null
 * @example
 * Time.fraction(1.5) // => [3, 2]
 * Time.fraction("6/4") // => [3, 2]
 * Time.fraction([2, 4]) // => [1, 2]
 * Time.fraction(1 / 3) // => null
 */
export function fraction(value: TimeValue): Fraction | null {
  if (typeof value === "number") return fromNumber(value);
  if (typeof value === "string") {
    const text = value.trim();
    const match = FRACTION_STRING.exec(text);
    if (match) return reduce(+match[1], +match[2]);
    return NUMBER_STRING.test(text) ? fromNumber(+text) : null;
  }
  if (Array.isArray(value) && value.length === 2) {
    return reduce(value[0], value[1]);
  }
  return null;
}

// fraction() without the copy of an already reduced input, for the
// arithmetic below: the result of every function is a new array anyway
function frac(value: TimeValue): Fraction | null {
  return isReduced(value) ? value : fraction(value);
}

/**
 * Add two time values. It returns `null` if one isn't valid.
 *
 * @example
 * Time.add([1, 3], [1, 6]) // => [1, 2]
 * Time.add(4, "1/3") // => [13, 3]
 */
export function add(a: TimeValue, b: TimeValue): Fraction | null {
  // unreduced terms first; reduced ones if a product overflows
  const fast = addTerms(terms(a), terms(b));
  if (fast) return fast;
  const x = frac(a);
  const y = frac(b);
  return x && y ? reduce(x[0] * y[1] + y[0] * x[1], x[1] * y[1]) : null;
}

/**
 * Subtract a time value from another. It returns `null` if one isn't valid.
 *
 * @example
 * Time.sub(4, [1, 3]) // => [11, 3]
 */
export function sub(a: TimeValue, b: TimeValue): Fraction | null {
  const y = terms(b);
  return y ? add(a, [-y[0], y[1]]) : null;
}

/**
 * Multiply two time values: a duration by a number of times, or by a tuplet
 * ratio. It returns `null` if one isn't valid.
 *
 * @example
 * Time.mul([1, 2], [2, 3]) // => [1, 3]
 * Time.mul([3, 2], 4) // => [6, 1]
 */
export function mul(a: TimeValue, b: TimeValue): Fraction | null {
  return mulTerms(terms(a), terms(b)) ?? mulTerms(frac(a), frac(b));
}

/**
 * Divide a time value by another: how many of the second fit in the first.
 * It returns `null` if one isn't valid or the divisor is 0.
 *
 * @example
 * Time.div(4, [1, 3]) // => [12, 1]
 */
export function div(a: TimeValue, b: TimeValue): Fraction | null {
  const x = terms(a);
  const y = terms(b);
  return (y && mulTerms(x, [y[1], y[0]])) ?? mulTerms(frac(a), invert(frac(b)));
}

/**
 * Compare two time values: negative if the first is earlier, 0 if they're
 * equal, positive if it's later, so it sorts a list. Invalid values sort as
 * equal (0).
 *
 * @example
 * Time.compare([1, 3], 0.5) // => -1
 * [[3, 2], [1, 3], 1].sort(Time.compare) // => [[1, 3], 1, [3, 2]]
 */
export function compare(a: TimeValue, b: TimeValue): number {
  const sign = cross(a, b);
  if (sign !== null) return sign;
  const x = frac(a);
  const y = frac(b);
  return x && y ? Math.sign(x[0] * y[1] - y[0] * x[1]) : 0;
}

/**
 * Test whether two time values are equal: `[2, 4]`, `"1/2"` and `0.5` are.
 * It returns `false` if one isn't valid.
 *
 * @example
 * Time.equal([2, 4], 0.5) // => true
 */
export function equal(a: TimeValue, b: TimeValue): boolean {
  const sign = cross(a, b);
  if (sign !== null) return sign === 0;
  const x = frac(a);
  const y = frac(b);
  return !!x && !!y && x[0] === y[0] && x[1] === y[1];
}

/**
 * Get a time value as a number of quarter notes, for an app's output (an
 * audio library, MIDI ticks). It returns `null` if it isn't valid.
 *
 * @example
 * Time.toNumber([3, 2]) // => 1.5
 */
export function toNumber(value: TimeValue): number | null {
  // n / d of unreduced terms is the same number: the division of two exact
  // integers is rounded once
  const x = terms(value);
  return x ? x[0] / x[1] + 0 : null;
}

/**
 * Get a time value as a string: `"3/2"`, or `"3"` for a whole number of
 * quarters. It returns `""` if it isn't valid.
 *
 * @example
 * Time.toString([3, 2]) // => "3/2"
 * Time.toString(4) // => "4"
 */
export function toString(value: TimeValue): string {
  const x = frac(value);
  if (!x) return "";
  return x[1] === 1 ? `${x[0]}` : `${x[0]}/${x[1]}`;
}

/**
 * Get a meter from a time signature, in quarter notes: the length of its
 * bar, of its beat and of each of its pulses.
 *
 * - The **beat** is the lower note, what `"bar:beat"` counts (as MEI and most
 *   music software do): a quarter in 4/4, an eighth in 6/8 and in 7/8.
 * - The **pulses** are the groups the meter is felt in: one per lower note in
 *   simple meters (4/4 has four quarters, 2/2 two half notes); a dotted note
 *   per three in compound meters (6/8 has two dotted quarters, 3/8 one);
 *   one per group in additive meters (2+2+3/8 has a quarter, a quarter and a
 *   dotted quarter); one per lower note otherwise (7/8 isn't grouped by
 *   guess: write 2+2+3/8).
 *
 * It returns a meter with `empty: true` if the time signature isn't valid.
 *
 * @param timeSignature - a time signature, like "6/8" or "2+2+3/8"
 * @returns the meter
 * @example
 * Time.meter("6/8") // => { empty: false, name: "6/8", bar: [3, 1], beat: [1, 2], pulses: [[3, 2], [3, 2]] }
 * Time.meter("2+2+3/8").pulses // => [[1, 1], [1, 1], [3, 2]]
 */
export function meter(timeSignature: TimeSignatureLiteral | Meter): Meter {
  if (isMeter(timeSignature)) return timeSignature;
  const ts = getTimeSignature(timeSignature as TimeSignatureLiteral);
  if (ts.empty) return NO_METER;
  const lower = ts.lower;
  const upper = Array.isArray(ts.upper)
    ? ts.upper.reduce((a, b) => a + b, 0)
    : ts.upper;
  if (!Number.isSafeInteger(upper * 4)) return NO_METER;
  const note = (count: number) => reduce(count * 4, lower) as Fraction;
  const pulses: Fraction[] = ts.additive.length
    ? ts.additive.map(note)
    : ts.type === "compound"
      ? Array.from({ length: upper / 3 }, () => note(3))
      : Array.from({ length: upper }, () => note(1));
  return {
    empty: false,
    name: ts.name,
    bar: note(upper),
    beat: note(1),
    pulses,
  };
}

function isMeter(value: unknown): value is Meter {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const { bar, beat, pulses } = value as Meter;
  return (
    !!frac(bar) &&
    !!frac(beat) &&
    Array.isArray(pulses) &&
    pulses.every((p) => frac(p))
  );
}

// The sum of fractions, or null if one isn't valid or it overflows
function sum(values: (TimeValue | null)[]): Fraction | null {
  let total: Fraction | null = [0, 1];
  for (const value of values) {
    total = value === null || total === null ? null : add(total, value);
  }
  return total;
}

/**
 * Get the length of a duration value ("q", "eighth", "h." with dots) in
 * quarter notes. Tuplets are a multiplication: a triplet eighth is
 * `Time.mul(Time.duration("e"), [2, 3])`. It returns `null` if the name
 * isn't a duration.
 *
 * @example
 * Time.duration("q.") // => [3, 2]
 * Time.duration("e") // => [1, 2]
 * Time.duration("w") // => [4, 1]
 */
export function duration(name: string): Fraction | null {
  const value = getDuration(name);
  return value.empty ? null : reduce(value.fraction[0] * 4, value.fraction[1]);
}

const BAR_BEAT = /^(\d+):(\d+)(?:\+(\d+)\/(\d+))?$/;

/**
 * Get the position of a bar and beat in a meter, in quarter notes from the
 * start. The text is `"bar:beat"`, both from 1, with an optional fraction of
 * the beat: `"2:3+1/3"` is a third of the way into beat 3 of bar 2. The
 * beat is the lower note of the meter, so in 6/8 `"1:4"` is the second
 * dotted quarter. It returns `null` if the text isn't valid in the meter.
 *
 * @param text - the bar and beat, like "2:3" or "2:3+1/3"
 * @param timeSignature - the meter, like "4/4"
 * @returns the position in quarter notes, or null
 * @example
 * Time.fromBarBeat("2:3", "4/4") // => [6, 1]
 * Time.fromBarBeat("2:3+1/3", "4/4") // => [19, 3]
 * Time.fromBarBeat("1:4", "6/8") // => [3, 2]
 */
export function fromBarBeat(
  text: string,
  timeSignature: TimeSignatureLiteral | Meter,
): Fraction | null {
  const m = meter(timeSignature);
  const match = typeof text === "string" ? BAR_BEAT.exec(text.trim()) : null;
  if (m.empty || !match) return null;
  const bar = +match[1];
  const beat = +match[2];
  const offset: Fraction = match[3] ? [+match[3], +match[4]] : [0, 1];
  const beats = div(m.bar, m.beat);
  if (!beats || bar < 1 || beat < 1 || beat > beats[0] / beats[1]) return null;
  if (offset[1] === 0 || offset[0] >= offset[1]) return null;
  return sum([mul(bar - 1, m.bar), mul(beat - 1, m.beat), mul(offset, m.beat)]);
}

/**
 * Get the bar and beat of a position in a meter, as `"bar:beat"` from 1,
 * with the fraction of the beat when it's off the beat: the inverse of
 * `Time.fromBarBeat`. It returns `""` if the position is negative or isn't
 * valid.
 *
 * @param position - the position in quarter notes from the start
 * @param timeSignature - the meter, like "4/4"
 * @returns the bar and beat, like "2:3+1/3"
 * @example
 * Time.toBarBeat([19, 3], "4/4") // => "2:3+1/3"
 * Time.toBarBeat(28, "4/4") // => "8:1"
 */
export function toBarBeat(
  position: TimeValue,
  timeSignature: TimeSignatureLiteral | Meter,
): string {
  const m = meter(timeSignature);
  const pos = frac(position);
  if (m.empty || !pos || pos[0] < 0) return "";
  const bars = div(pos, m.bar);
  if (!bars) return "";
  const bar = Math.floor(bars[0] / bars[1]);
  const inBar = sub(pos, mul(bar, m.bar) ?? NaN);
  const beats = inBar && div(inBar, m.beat);
  if (!beats) return "";
  const beat = Math.floor(beats[0] / beats[1]);
  const offset = sub(beats, beat) as Fraction;
  const rest = offset[0] === 0 ? "" : `+${offset[0]}/${offset[1]}`;
  return `${bar + 1}:${beat + 1}${rest}`;
}

/**
 * Get the metric weight of a position in a meter: 1 on the downbeat, and
 * half for each level below it, so a stronger place has a larger weight. The
 * levels come from the meter's pulses (see `Time.meter`):
 *
 * - the bar, then its halves when it has an even number of equal pulses,
 *   more than two (and their halves, while they have an even number too): in
 *   4/4 the third beat is 1/2, the second and fourth 1/4;
 * - the pulses: in 3/4 the second and third beats are 1/2; in 6/8 the second
 *   dotted quarter is 1/2; in 2+2+3/8 the second and third groups are 1/2;
 * - inside a pulse, its beats (in 6/8 the eighths are 1/4), then halves of
 *   halves (in 4/4 an eighth off the beat is 1/8, a sixteenth 1/16), or the
 *   parts of a tuplet: thirds for a triplet (in 4/4 a triplet eighth off the
 *   beat is 1/8, the level of the eighths).
 *
 * These are the weights music21 gives as beat strength, except that it puts
 * triplets and what's finer at its lowest level. The position is taken in its
 * bar, so a position from the start of a piece in one meter works too. It
 * returns `null` if the position or the meter aren't valid.
 *
 * @param position - a position in the bar, or from the start, in quarter notes
 * @param timeSignature - the meter, like "4/4" or "2+2+3/8"
 * @returns the weight, from 1 (the downbeat) down, or `null`
 * @example
 * Time.metricWeight(0, "4/4") // => 1
 * Time.metricWeight(2, "4/4") // => 0.5
 * Time.metricWeight([1, 2], "4/4") // => 0.125
 * Time.metricWeight([3, 2], "6/8") // => 0.5
 * Time.metricWeight(1, "6/8") // => 0.25
 */
export function metricWeight(
  position: TimeValue,
  timeSignature: TimeSignatureLiteral | Meter,
): number | null {
  const m = meterOf(timeSignature);
  const pos = frac(position);
  if (m.empty || !pos || !m.pulses.length) return null;
  // in integers: units of 1/unit of a quarter, a denominator of everything
  let unit = pos[1];
  for (const f of [m.bar, m.beat, ...m.pulses])
    unit = (unit / gcd(unit, f[1])) * f[1];
  const int = (f: Fraction) => (f[0] * unit) / f[1];
  const bar = int(m.bar);
  const at = int(pos);
  if (!Number.isSafeInteger(at) || !Number.isSafeInteger(bar)) return null;
  // the position in its bar
  const x = ((at % bar) + bar) % bar;
  if (x === 0) return 1;
  let level = 0;
  // halves of the bar (and of its halves) with an even number of equal
  // pulses, more than two: groups of n/2, n/4… pulses
  const pulses = m.pulses.map(int);
  const n = pulses.length;
  const equal = pulses.every((p) => p === pulses[0]);
  for (let size = n; equal && size % 2 === 0 && size > 2;) {
    size /= 2;
    level++;
    if (x % (size * pulses[0]) === 0) return weight(level);
  }
  // the pulses (a bar of one pulse is that pulse)
  if (n > 1) level++;
  let start = 0;
  let span = pulses[0];
  for (const pulse of pulses) {
    if (x < start + pulse) {
      span = pulse;
      break;
    }
    start += pulse;
  }
  if (x === start) return weight(level);
  // inside the pulse, the place a/b of the span: split the span by its beats,
  // then by the smallest prime of b, until the position starts a part
  let a = x - start;
  let b = span;
  let g = gcd(a, b);
  a /= g;
  b /= g;
  let beats = span / int(m.beat);
  for (let i = 0; i < 64; i++) {
    level++;
    const byBeats = Number.isInteger(beats) && beats > 1;
    const split = smallestPrime(byBeats ? beats : b);
    beats = byBeats ? beats / split : 0;
    a = (a * split) % b;
    if (a === 0) return weight(level);
    g = gcd(a, b);
    a /= g;
    b /= g;
  }
  return null;
}

const weight = (level: number) => 2 ** -level;

// the meters of time signatures as text, read once (metricWeight is called per note)
const METERS = new Map<string, Meter>();
function meterOf(timeSignature: TimeSignatureLiteral | Meter): Meter {
  if (typeof timeSignature !== "string") return meter(timeSignature);
  let m = METERS.get(timeSignature);
  if (!m) {
    m = meter(timeSignature);
    if (METERS.size < 1000) METERS.set(timeSignature, m);
  }
  return m;
}

function smallestPrime(n: number): number {
  for (let p = 2; p * p <= n; p++) if (n % p === 0) return p;
  return n;
}

/**
 * Get the positions of the onsets of a rhythm pattern (an array of 0s and
 * 1s, like `RhythmPattern` makes), with each step lasting `step` quarter
 * notes, from `start` (0 by default). It returns `[]` if the pattern isn't
 * an array of 0s and 1s or a time value isn't valid.
 *
 * @param pattern - the rhythm pattern
 * @param step - the length of a step: `[1, 2]` for eighth notes
 * @param start - where the pattern starts (optional)
 * @returns the position of each onset, in quarter notes
 * @example
 * Time.onsets([1, 0, 0, 1, 0, 0, 1, 0], [1, 2]) // => [[0, 1], [3, 2], [3, 1]]
 * Time.onsets([1, 1, 1], [1, 3], 4) // => [[4, 1], [13, 3], [14, 3]]
 */
export function onsets(
  pattern: number[],
  step: TimeValue,
  start: TimeValue = 0,
): Fraction[] {
  const size = frac(step);
  const from = frac(start);
  if (!Array.isArray(pattern) || !size || !from) return [];
  if (!pattern.every((x) => x === 0 || x === 1)) return [];
  const positions: Fraction[] = [];
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] !== 1) continue;
    const position = sum([from, mul(size, i)]);
    if (!position) return [];
    positions.push(position);
  }
  return positions;
}
