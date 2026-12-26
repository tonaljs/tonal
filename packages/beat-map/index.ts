import type { Fraction, TimeValue } from "@tonaljs/time";
import { add, fraction, mul, toNumber } from "@tonaljs/time";

/**
 * A position and the time it's played at.
 */
export type BeatMapEntry = {
  /** The position, in quarter notes from the start of the piece */
  position: Fraction;
  /** When it's played, in seconds */
  time: number;
};

/**
 * Positions and the times they're played at, sorted, with both increasing.
 * Between two entries time goes at a constant rate; before the first and
 * after the last, at the rate of the nearest pair.
 */
export type BeatMap = BeatMapEntry[];

/**
 * A tempo from a position on, in quarter notes per minute (as MIDI files and
 * MusicXML count it: a 6/8 at 60 dotted quarters a minute is 90).
 */
export type Tempo = { position: Fraction; qpm: number };

/**
 * A beat map from tempo changes: a tempo holds until the next change, the
 * first one also before it, and the last one after it. Position 0 is played
 * at 0 seconds. Changes come in any order; a tempo that isn't a positive
 * number, or a position that isn't valid, is left out, and of two changes at
 * the same position the last one is kept (as in a MIDI file). It returns an
 * empty map if there's no valid change.
 *
 * The map has an entry at each change and one more, a quarter note after the
 * last, so that `tempos` gives the changes back.
 *
 * @param changes - the tempo changes: `{ position, qpm }`, in quarter notes per minute
 * @returns the beat map
 * @example
 * BeatMap.fromTempos([{ position: 0, qpm: 120 }, { position: 8, qpm: 60 }])
 * // => [
 * //   { position: [0, 1], time: 0 },
 * //   { position: [8, 1], time: 4 },
 * //   { position: [9, 1], time: 5 },
 * // ]
 */
export function fromTempos(
  changes: { position: TimeValue; qpm: number }[],
): BeatMap {
  if (!Array.isArray(changes)) return [];
  const byPosition = new Map<number, Tempo>();
  for (const change of changes) {
    const position = fraction(change?.position);
    const qpm = change?.qpm;
    if (!position || typeof qpm !== "number" || !(qpm > 0) || qpm === Infinity)
      continue;
    byPosition.set(num(position), { position, qpm });
  }
  const sorted = [...byPosition.values()].sort(
    (a, b) => num(a.position) - num(b.position),
  );
  if (sorted.length === 0) return [];
  const map: BeatMap = [];
  // Anchor at the tempo in effect at zero (or the first tempo if it is later).
  let anchor = 0;
  while (anchor + 1 < sorted.length && sorted[anchor + 1].position[0] <= 0) {
    anchor++;
  }
  const origin = sorted[anchor];
  let time = (num(origin.position) * 60) / origin.qpm;
  let earlierTime = time;
  for (let i = anchor - 1; i >= 0; i--) {
    const { position, qpm } = sorted[i];
    const quarters = num(sorted[i + 1].position) - num(position);
    earlierTime -= (quarters * 60) / qpm;
    map[i] = { position, time: earlierTime };
  }
  for (let i = anchor; i < sorted.length; i++) {
    const { position, qpm } = sorted[i];
    map.push({ position, time });
    const next = sorted[i + 1];
    const quarters = next ? num(next.position) - num(position) : 1;
    time += (quarters * 60) / qpm;
  }
  const last = sorted[sorted.length - 1].position;
  map.push({ position: add(last, 1) as Fraction, time });
  return map;
}

/**
 * A beat map from the times of beats, as a beat tracker or a list of tapped
 * beats gives them: the first time is the beat at `start`, and each one after
 * it a `beat` later. Times that aren't finite numbers, or that don't come
 * after the time before, are left out with their beat (the next time keeps
 * its own position). It returns an empty map if `beat` or `start` aren't
 * valid.
 *
 * @param times - the time of each beat, in seconds
 * @param options - `beat`, the beat's length in quarter notes (default 1;
 * `[3, 2]` for the dotted quarter of a 6/8), and `start`, the position of the
 * first beat (default 0)
 * @returns the beat map
 * @example
 * BeatMap.fromBeats([0.5, 1, 1.52, 2.01])
 * // => [
 * //   { position: [0, 1], time: 0.5 },
 * //   { position: [1, 1], time: 1 },
 * //   { position: [2, 1], time: 1.52 },
 * //   { position: [3, 1], time: 2.01 },
 * // ]
 */
export function fromBeats(
  times: number[],
  options: { beat?: TimeValue; start?: TimeValue } = {},
): BeatMap {
  const beat = fraction(options.beat ?? 1);
  const start = fraction(options.start ?? 0);
  if (!Array.isArray(times) || !beat || !start || beat[0] <= 0) return [];
  const map: BeatMap = [];
  for (let i = 0; i < times.length; i++) {
    const time = times[i];
    if (typeof time !== "number" || !Number.isFinite(time)) continue;
    if (map.length && time <= map[map.length - 1].time) continue;
    const position = add(start, mul(beat, i) as Fraction);
    if (position) map.push({ position, time });
  }
  return map;
}

/**
 * The time a position is played at, in seconds. Between two entries of the
 * map it's in proportion; before the first and after the last, at the rate of
 * the nearest pair. The position can be any number, not only an exact one,
 * so a position from `toPosition` goes back. It returns `null` if the map has
 * fewer than two entries or the position isn't valid.
 *
 * @param map - the beat map
 * @param position - a position in quarter notes from the start of the piece: a fraction, a number or a string
 * @returns the time in seconds, or `null`
 * @example
 * const map = BeatMap.fromTempos([{ position: 0, qpm: 120 }]);
 * BeatMap.toSeconds(map, [3, 2]) // => 0.75
 */
export function toSeconds(map: BeatMap, position: TimeValue): number | null {
  // any finite number, as toPosition returns: a played position isn't exact
  const p =
    typeof position === "number"
      ? Number.isFinite(position)
        ? position
        : null
      : toNumber(position);
  if (p === null || !Array.isArray(map) || map.length < 2) return null;
  const i = segment(map, p, (e) => num(e.position));
  const a = map[i];
  const b = map[i + 1];
  const pa = num(a.position);
  const time = a.time + ((p - pa) * (b.time - a.time)) / (num(b.position) - pa);
  return Number.isFinite(time) ? time : null;
}

/**
 * The position played at a time, in quarter notes from the start of the
 * piece. It's a number, not a fraction: what's played isn't on a grid (to
 * place it on one, quantize it). It returns `null` if the map has fewer than
 * two entries or the time isn't a finite number.
 *
 * @param map - the beat map
 * @param time - a time in seconds
 * @returns the position in quarter notes, or `null`
 * @example
 * const map = BeatMap.fromBeats([0.5, 1, 1.52, 2.01]);
 * BeatMap.toPosition(map, 1.26) // => 1.5
 */
export function toPosition(map: BeatMap, time: number): number | null {
  if (typeof time !== "number" || !Number.isFinite(time)) return null;
  if (!Array.isArray(map) || map.length < 2) return null;
  const i = segment(map, time, (e) => e.time);
  const a = map[i];
  const b = map[i + 1];
  const pa = num(a.position);
  const position =
    pa + ((time - a.time) * (num(b.position) - pa)) / (b.time - a.time);
  return Number.isFinite(position) ? position : null;
}

/**
 * The tempo between each entry of a map and the next, in quarter notes per
 * minute, from the entry's position: the changes of `fromTempos` given back,
 * or the tempo of each beat of `fromBeats`. It's one less than the entries.
 *
 * @param map - the beat map
 * @returns the tempos, `{ position, qpm }`
 * @example
 * BeatMap.tempos(BeatMap.fromBeats([0.5, 1, 1.52, 2.01]))
 * // => [
 * //   { position: [0, 1], qpm: 120 },
 * //   { position: [1, 1], qpm: 115.38461538461539 },
 * //   { position: [2, 1], qpm: 122.44897959183679 },
 * // ]
 */
export function tempos(map: BeatMap): Tempo[] {
  if (!Array.isArray(map)) return [];
  const result: Tempo[] = [];
  for (let i = 0; i + 1 < map.length; i++) {
    const quarters = num(map[i + 1].position) - num(map[i].position);
    const seconds = map[i + 1].time - map[i].time;
    result.push({ position: map[i].position, qpm: (60 * quarters) / seconds });
  }
  return result;
}

/**
 * A played position on the grid: the exact `position`, what was played
 * beyond it (`offset`, in quarter notes: positive is late), and the
 * `division` chosen for its beat.
 */
export type Quantized = {
  position: Fraction;
  offset: number;
  division: number;
};

/** A note this close to a step (a fraction of the step) is on it. */
const EXACT = 1e-9;

/** Notes closer than this (in beats) are played together and can share a step. */
const TOGETHER = 1 / 32;

/**
 * Played positions (numbers, as `toPosition` gives them) placed on a grid,
 * with a division chosen for each beat. The notes of a beat share its
 * division: the smallest of `divisions` that puts every note within
 * `tolerance` of a step (a fraction of the step: 0.2 of an eighth is 0.1 of
 * a beat), without putting two notes on one step (unless
 * they're played together, less than 1/32 of a beat apart). When none does,
 * the division with the least largest distance to a step. What was played beyond the
 * step is kept, as `offset`: the feel.
 *
 * A beat is `beat` quarter notes long (a quarter by default; `[3, 2]` for the
 * dotted quarter of a 6/8), counted from position 0. The result has one entry
 * per position, in the same order, and `null` for a position that isn't a
 * finite number; all `null` if the options aren't valid.
 *
 * Choosing the division per beat is what recovers a transcription from
 * playing (a fixed fine grid puts swung eighths on triplets), but it doesn't
 * know the style: pass the divisions it can have (`[1, 2, 4]` for straight
 * sixteenths, `[1, 3]` for a shuffle, `[1, 2, 3, 4, 6]` with sextuplets).
 * A beat whose notes are all on the grid of a candidate takes the smallest
 * such candidate, so they stay where they are. The notes of different voices
 * can need different divisions in one beat (sixteenths against triplets):
 * quantize each voice on its own.
 *
 * @param positions - played positions, in quarter notes
 * @param options - `divisions`, the candidate steps per beat (default
 * `[1, 2, 3, 4]`); `beat`, the beat's length in quarter notes (default 1);
 * `tolerance`, the largest distance to a step, as a fraction of the step
 * (default 0.2)
 * @returns one `{ position, offset, division }` (or `null`) per position
 * @example
 * // two eighths, a little late, then a triplet
 * BeatMap.quantize([0.0625, 0.5625, 1, 1.3125, 1.6875])
 * // => [
 * //   { position: [0, 1], offset: 0.0625, division: 2 },
 * //   { position: [1, 2], offset: 0.0625, division: 2 },
 * //   { position: [1, 1], offset: 0, division: 3 },
 * //   { position: [4, 3], offset: -0.02083333333333326, division: 3 },
 * //   { position: [5, 3], offset: 0.02083333333333326, division: 3 },
 * // ]
 */
export function quantize(
  positions: number[],
  options: { divisions?: number[]; beat?: TimeValue; tolerance?: number } = {},
): (Quantized | null)[] {
  if (!Array.isArray(positions)) return [];
  const beat = fraction(options.beat ?? 1);
  const tolerance = options.tolerance ?? 0.2;
  const divisions = Array.isArray(options.divisions)
    ? [...new Set(options.divisions)]
        .filter((d) => Number.isInteger(d) && d > 0)
        .sort((a, b) => a - b)
    : [1, 2, 3, 4];
  const result: (Quantized | null)[] = positions.map(() => null);
  if (
    !beat ||
    beat[0] <= 0 ||
    !divisions.length ||
    typeof tolerance !== "number" ||
    !(tolerance >= 0 && tolerance <= 0.5)
  )
    return result;
  const beatLength = num(beat);
  // the notes of each beat, by index, with their place in it (in beats)
  const beats = new Map<number, { index: number; x: number }[]>();
  positions.forEach((p, index) => {
    if (typeof p !== "number" || !Number.isFinite(p)) return;
    const inBeats = p / beatLength;
    const b = Math.floor(inBeats);
    const notes = beats.get(b) ?? [];
    notes.push({ index, x: inBeats - b });
    beats.set(b, notes);
  });
  for (const [b, notes] of beats) {
    notes.sort((m, n) => m.x - n.x);
    const xs = notes.map((n) => n.x);
    const division =
      divisions.find((d) => fits(xs, d, EXACT)) ??
      divisions.find((d) => fits(xs, d, tolerance)) ??
      closest(xs, divisions);
    for (const { index, x } of notes) {
      const step = Math.round(x * division);
      const position = mul(beat, [b * division + step, division]) as Fraction;
      result[index] = {
        position,
        offset: positions[index] - num(position),
        division,
      };
    }
  }
  return result;
}

/** Every note (sorted) within tolerance (of a step) of a step, and no step shared by notes not played together. */
function fits(xs: number[], division: number, tolerance: number): boolean {
  let stepStart = 0; // the first note on the current step
  for (let i = 0; i < xs.length; i++) {
    const step = Math.round(xs[i] * division);
    if (Math.abs(xs[i] * division - step) > tolerance) return false;
    if (i === 0 || step !== Math.round(xs[i - 1] * division)) stepStart = i;
    else if (xs[i] - xs[stepStart] >= TOGETHER) return false;
  }
  return true;
}

/** The division with the least largest distance to a step (the smallest of equals). */
function closest(xs: number[], divisions: number[]): number {
  let best = divisions[0];
  let bestDistance = Infinity;
  for (const d of divisions) {
    let distance = 0;
    for (const x of xs)
      distance = Math.max(distance, Math.abs(x - Math.round(x * d) / d));
    if (distance < bestDistance - 1e-12) {
      best = d;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * A groove template: how each step of a beat is played. `offsets` has one
 * entry per step of the beat's `division`, in quarter notes (positive is
 * late), as `quantize` gives them; `velocities`, if given, one factor per
 * step (1 is as written). The offsets are against the beat, the beat map's
 * time: a soloist who plays behind the beat has a positive offset on the
 * downbeat too.
 */
export type Groove = {
  division: number;
  /** The beat's length, in quarter notes */
  beat: Fraction;
  offsets: number[];
  velocities?: number[];
};

/**
 * The groove of a swing ratio: the first eighth of each beat long and the
 * second short, `ratio` to 1 (2 is a triplet swing, 1 is straight). Swing
 * ratios measured in jazz are mostly well under 2. With `beat` the length of
 * the pair, `[1, 2]` for swung sixteenths. It returns `null` if the ratio
 * isn't a positive number.
 *
 * @param ratio - the long to short ratio
 * @param options - `beat`, the length of the swung pair in quarter notes (default 1)
 * @returns the groove, or `null`
 * @example
 * BeatMap.swing(2)
 * // => { division: 2, beat: [1, 1], offsets: [0, 0.16666666666666663] }
 */
export function swing(
  ratio: number,
  options: { beat?: TimeValue } = {},
): Groove | null {
  const beat = fraction(options.beat ?? 1);
  if (typeof ratio !== "number" || !(ratio > 0) || ratio === Infinity)
    return null;
  if (!beat || beat[0] <= 0) return null;
  return {
    division: 2,
    beat,
    offsets: [0, (ratio / (1 + ratio) - 0.5) * num(beat)],
  };
}

/**
 * The groove of a performance: the median offset of each step of the beat,
 * from what `quantize` gives. Notes that aren't on a step of `division` are
 * left out; a step with no notes takes the offset in proportion between the
 * steps around it that have some (0 if no step has notes). With `velocities` (one per
 * entry, as the notes have them), each step's median velocity over the
 * median of all, as a factor (1 for a step with no notes). It returns `null` if the options aren't valid,
 * or if the groove would play a step after the next one (too few notes for
 * that many steps).
 *
 * @param quantized - the result of `quantize`
 * @param options - `division`, the steps per beat (default 2); `beat`, the
 * beat's length in quarter notes (default 1); `velocities`, the velocity of
 * each note
 * @returns the groove, or `null`
 * @example
 * BeatMap.grooveFrom(BeatMap.quantize([0.0625, 0.5625, 1.03125, 1.59375]))
 * // => { division: 2, beat: [1, 1], offsets: [0.046875, 0.078125] }
 */
export function grooveFrom(
  quantized: (Quantized | null)[],
  options: { division?: number; beat?: TimeValue; velocities?: number[] } = {},
): Groove | null {
  const division = options.division ?? 2;
  const beat = fraction(options.beat ?? 1);
  if (!Array.isArray(quantized) || !beat || beat[0] <= 0) return null;
  if (!Number.isInteger(division) || division <= 0) return null;
  const velocities = Array.isArray(options.velocities)
    ? options.velocities
    : undefined;
  const offsets: number[][] = Array.from({ length: division }, () => []);
  const vels: number[][] = Array.from({ length: division }, () => []);
  const all: number[] = [];
  quantized.forEach((q, i) => {
    if (!q || typeof q !== "object") return;
    const position = fraction(q.position);
    if (!position || typeof q.offset !== "number" || !Number.isFinite(q.offset))
      return;
    const steps = (num(position) / num(beat)) * division;
    const step = Math.round(steps);
    if (Math.abs(steps - step) > 1e-9) return;
    const k = ((step % division) + division) % division;
    offsets[k].push(q.offset);
    const v = velocities?.[i];
    if (typeof v === "number" && Number.isFinite(v)) {
      vels[k].push(v);
      all.push(v);
    }
  });
  const groove: Groove = { division, beat, offsets: fill(offsets.map(median)) };
  if (velocities && all.length) {
    const m = median(all);
    groove.velocities = vels.map((xs) => (xs.length && m ? median(xs) / m : 1));
  }
  return grooveOf(groove) ? groove : null;
}

/**
 * Where a written position is played with a groove, in quarter notes: the
 * position plus its step's offset. Between two steps the offset goes in
 * proportion, so the groove is a warp of time that keeps the order of the
 * notes. It returns `null` if the position or the groove aren't valid (a
 * groove is valid if no step is played after the next one).
 *
 * @param groove - the groove template
 * @param position - a written position in quarter notes (a fraction, a number or a string)
 * @returns the played position, a number, or `null`
 * @example
 * BeatMap.applyGroove(BeatMap.swing(2), [3, 2]) // => 1.6666666666666665
 */
export function applyGroove(
  groove: Groove,
  position: TimeValue,
): number | null {
  const p = anyNumber(position);
  const g = grooveOf(groove);
  if (p === null || !g) return null;
  const u = p / g.beatLength;
  const b = Math.floor(u);
  const x = (u - b) * g.division;
  const k = Math.min(Math.floor(x), g.division - 1);
  const played = g.points[k] + (x - k) * (g.points[k + 1] - g.points[k]);
  return (b + played) * g.beatLength;
}

/**
 * Where a played position would be written without the groove: the inverse
 * of `applyGroove`. Straighten what was played before `quantize` it, so a
 * swung eighth isn't taken for a triplet. It returns `null` if the position
 * or the groove aren't valid.
 *
 * @param groove - the groove template
 * @param played - a played position in quarter notes
 * @returns the straightened position, a number, or `null`
 * @example
 * BeatMap.straighten(BeatMap.swing(2), 1.6666666666666665) // => 1.5
 */
export function straighten(groove: Groove, played: number): number | null {
  const p = anyNumber(played);
  const g = grooveOf(groove);
  if (p === null || !g) return null;
  const u = p / g.beatLength;
  // the beat whose played span [points[0], points[division]) holds u
  const b = Math.floor(u - g.points[0]);
  const y = u - b;
  let k = 0;
  while (k < g.division - 1 && y >= g.points[k + 1]) k++;
  const x = k + (y - g.points[k]) / (g.points[k + 1] - g.points[k]);
  return (b + x / g.division) * g.beatLength;
}

/**
 * The velocity factor of a written position with a groove: its nearest
 * step's, or 1 if the groove has no velocities. It returns `null` if the
 * position or the groove aren't valid.
 *
 * @param groove - the groove template
 * @param position - a written position in quarter notes
 * @returns the velocity factor, or `null`
 * @example
 * const groove = { division: 2, beat: [1, 1], offsets: [0, 0], velocities: [1, 0.8] };
 * BeatMap.velocityAt(groove, [1, 2]) // => 0.8
 */
export function velocityAt(groove: Groove, position: TimeValue): number | null {
  const p = anyNumber(position);
  const g = grooveOf(groove);
  if (p === null || !g) return null;
  if (!g.velocities) return 1;
  const step = Math.round((p / g.beatLength) * g.division);
  return g.velocities[((step % g.division) + g.division) % g.division];
}

/** A groove's played step points in beats (points[division] = 1 + points[0]), or null if it isn't valid. */
function grooveOf(groove: Groove) {
  if (!groove || typeof groove !== "object") return null;
  const { division, offsets, velocities } = groove;
  const beat = fraction(groove.beat);
  if (!beat || beat[0] <= 0) return null;
  if (!Number.isInteger(division) || division <= 0) return null;
  if (!Array.isArray(offsets) || offsets.length !== division) return null;
  if (!offsets.every((o) => typeof o === "number" && Number.isFinite(o)))
    return null;
  if (
    velocities !== undefined &&
    (!Array.isArray(velocities) ||
      velocities.length !== division ||
      !velocities.every((v) => typeof v === "number" && Number.isFinite(v)))
  )
    return null;
  const beatLength = num(beat);
  // the played place of each step in the beat, and of the next downbeat
  const points = [...offsets, offsets[0]].map(
    (o, k) => k / division + o / beatLength,
  );
  for (let k = 0; k < division; k++)
    if (!(points[k + 1] - points[k] > 1e-9)) return null;
  return { division, beatLength, points, velocities };
}

/** Any finite number, or an exact time value. */
function anyNumber(value: TimeValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return toNumber(value);
}

/** Steps without a value (NaN) in proportion between the nearest ones with a value, around the beat. */
function fill(values: number[]): number[] {
  const n = values.length;
  const known = values.flatMap((v, k) => (Number.isNaN(v) ? [] : [k]));
  if (!known.length) return values.map(() => 0);
  return values.map((v, k) => {
    if (!Number.isNaN(v)) return v;
    // the known steps before and after k, going around the beat
    const before =
      [...known].reverse().find((j) => j < k) ?? known[known.length - 1];
    const after = known.find((j) => j > k) ?? known[0];
    const span = (after - before + n) % n || n;
    const t = ((k - before + n) % n) / span;
    return values[before] + t * (values[after] - values[before]);
  });
}

function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const num = (f: Fraction) => f[0] / f[1];

/** The index of the pair [i, i + 1] for a value: the last entry at or before it. */
function segment(
  map: BeatMap,
  value: number,
  key: (e: BeatMapEntry) => number,
): number {
  let lo = 0;
  let hi = map.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (key(map[mid]) <= value) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
