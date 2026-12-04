import { type BeatMap, toPosition, toSeconds } from "@tonaljs/beat-map";
import type { TimeValue } from "@tonaljs/time";
import { add } from "@tonaljs/time";
import { beatMapOf, frac, isNumber, range } from "./shared";

/** A note to tokenize: a tonal event with a MIDI number as `value` */
export type CompoundNoteInput = {
  /** A MIDI note number, 0 to 127 */
  value: number;
  /** In quarter notes from the start */
  start: TimeValue;
  /** In quarter notes */
  duration: TimeValue;
  /** 1 to 127. Default 100. */
  velocity?: number;
};

/** A decoded note: positions in quarter notes, and in seconds */
export type CompoundNoteDecoded = {
  value: number;
  /** In quarter notes, from the seconds through the beat map */
  start: number;
  duration: number;
  /** The centre of its velocity bin */
  velocity: number;
  /** The onset in seconds */
  time: number;
  /** The duration in seconds */
  timeDuration: number;
};

/** The vocabulary of a compound note: steps a second and the bins */
export type CompoundNoteVocab = {
  /** Steps a second */
  stepsPerSecond: number;
  /** The steps from the previous onset each delta index stands for, ascending */
  delta: number[];
  /** The steps each duration index stands for, ascending */
  duration: number[];
  /** The width of a velocity bin: index `floor(velocity / velocityStep)` */
  velocityStep: number;
};

/** The options of `encode` and `decode`: a beat map and the vocabulary */
export type CompoundNoteOptions = Partial<CompoundNoteVocab> & {
  beatMap?: BeatMap;
};

/**
 * The default vocabulary: steps of 1/48 of a second (a 24th of a quarter
 * note at 120 a minute); deltas of 0 to 48 steps one by one, then up to 6
 * seconds; durations of 1 to 96 steps one by one, then up to 10 seconds;
 * 16 velocity bins of 8.
 */
export const VOCAB: CompoundNoteVocab = Object.freeze({
  stepsPerSecond: 48,
  delta: Object.freeze([
    ...range(0, 48),
    54,
    60,
    72,
    84,
    96,
    120,
    144,
    192,
    240,
    288,
  ]) as number[],
  duration: Object.freeze([
    ...range(1, 96),
    108,
    120,
    144,
    168,
    192,
    240,
    288,
    384,
    480,
  ]) as number[],
  velocityStep: 8,
});

/** The index of the nearest bin; ties to the lower one */
function binOf(bins: number[], value: number): number {
  let best = 0;
  for (let i = 1; i < bins.length; i++)
    if (Math.abs(bins[i] - value) < Math.abs(bins[best] - value)) best = i;
  return best;
}

function vocabOf(o: CompoundNoteOptions | undefined): CompoundNoteVocab {
  const ok = (bins: unknown): bins is number[] =>
    Array.isArray(bins) && bins.length > 0 && bins.every(isNumber);
  return {
    stepsPerSecond:
      isNumber(o?.stepsPerSecond) && o.stepsPerSecond > 0
        ? o.stepsPerSecond
        : VOCAB.stepsPerSecond,
    delta: ok(o?.delta) ? o.delta : VOCAB.delta,
    duration: ok(o?.duration) ? o.duration : VOCAB.duration,
    velocityStep:
      isNumber(o?.velocityStep) && o.velocityStep > 0
        ? o.velocityStep
        : VOCAB.velocityStep,
  };
}

/**
 * Compound note tokens: one row a note, `[delta, pitch, duration,
 * velocity]`, each an index of its vocabulary. Onsets and ends are seconds
 * (from the beat map, default 120 quarter notes a minute) in steps of
 * `stepsPerSecond`, rounded; the notes are sorted by onset step, then
 * pitch. `delta` is the bin nearest the steps from the previous onset (0
 * for the first note), `duration` the bin nearest its steps (at least one),
 * `velocity` the bin `floor(velocity / velocityStep)`. A bin's ties go to
 * the lower one; values past the last bin go to the last. Notes that aren't
 * valid are left out. For a piano, hold the notes with the pedal first
 * (`MidiFile.events(file, { sustain: true })`).
 *
 * @param notes - the notes
 * @param options - `beatMap`, and the vocabulary (`VOCAB` by default)
 * @returns the rows
 * @example
 * CompoundNote.encode([
 *   { value: 60, start: 0, duration: 1, velocity: 80 },
 *   { value: 64, start: 1, duration: 1, velocity: 80 },
 * ]);
 * // => [[0, 60, 23, 10], [24, 64, 23, 10]]
 */
export function encode(
  notes: CompoundNoteInput[],
  options: CompoundNoteOptions = {},
): number[][] {
  if (!Array.isArray(notes)) return [];
  const map = beatMapOf(options?.beatMap);
  const v = vocabOf(options);
  const maxVelocity = Math.ceil(128 / v.velocityStep) - 1;
  const steps: { on: number; off: number; pitch: number; velocity: number }[] =
    [];
  for (const n of notes) {
    if (!n || !Number.isInteger(n.value) || n.value < 0 || n.value > 127)
      continue;
    const start = frac(n.start);
    const duration = frac(n.duration);
    if (!start || !duration || start[0] < 0 || duration[0] < 0) continue;
    const on = toSeconds(map, start);
    const off = toSeconds(map, add(start, duration) ?? start);
    if (on === null || off === null) continue;
    steps.push({
      on: Math.round(on * v.stepsPerSecond),
      off: Math.round(off * v.stepsPerSecond),
      pitch: n.value,
      velocity: isNumber(n.velocity) ? n.velocity : 100,
    });
  }
  steps.sort((a, b) => a.on - b.on || a.pitch - b.pitch);
  let previous = steps.length ? steps[0].on : 0;
  return steps.map((n) => {
    const row = [
      binOf(v.delta, n.on - previous),
      n.pitch,
      binOf(v.duration, Math.max(1, n.off - n.on)),
      Math.max(
        0,
        Math.min(maxVelocity, Math.floor(n.velocity / v.velocityStep)),
      ),
    ];
    previous = n.on;
    return row;
  });
}

/**
 * The notes of compound note rows: onsets from the deltas (the first note
 * at 0 seconds), durations and velocities from their bins (a velocity bin's
 * centre), positions in quarter notes through the beat map (default 120
 * quarter notes a minute), and the seconds as `time` and `timeDuration`. A
 * row with an index out of its vocabulary is skipped.
 *
 * @param rows - the rows, `[delta, pitch, duration, velocity]`
 * @param options - `beatMap`, and the vocabulary (`VOCAB` by default)
 * @returns the notes
 * @example
 * CompoundNote.decode([[0, 60, 23, 10], [24, 64, 23, 10]]).map((n) => [n.value, n.start, n.duration, n.velocity]);
 * // => [[60, 0, 1, 84], [64, 1, 1, 84]]
 */
export function decode(
  rows: number[][],
  options: CompoundNoteOptions = {},
): CompoundNoteDecoded[] {
  if (!Array.isArray(rows)) return [];
  const map = beatMapOf(options?.beatMap);
  const v = vocabOf(options);
  const out: CompoundNoteDecoded[] = [];
  let step = 0;
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const [d, pitch, dur, vel] = row;
    const delta = v.delta[d];
    const steps = v.duration[dur];
    if (
      delta === undefined ||
      steps === undefined ||
      !Number.isInteger(pitch) ||
      pitch < 0 ||
      pitch > 127 ||
      !Number.isInteger(vel) ||
      vel < 0 ||
      vel * v.velocityStep > 127
    )
      continue;
    step += delta;
    const time = step / v.stepsPerSecond;
    const timeDuration = steps / v.stepsPerSecond;
    const start = toPosition(map, time);
    const end = toPosition(map, time + timeDuration);
    if (start === null || end === null) continue;
    out.push({
      value: pitch,
      start,
      duration: end - start,
      velocity: Math.min(
        127,
        Math.floor(vel * v.velocityStep + v.velocityStep / 2),
      ),
      time,
      timeDuration,
    });
  }
  return out;
}
