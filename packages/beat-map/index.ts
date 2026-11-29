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
  // position 0 at 0 seconds, at the first tempo when the first change is later
  let time = (num(sorted[0].position) * 60) / sorted[0].qpm;
  for (let i = 0; i < sorted.length; i++) {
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
