import { type BeatMap, toPosition, toSeconds } from "@tonaljs/beat-map";
import type { TimeValue } from "@tonaljs/time";
import { add } from "@tonaljs/time";
import { beatMapOf, frac, isNumber, rint } from "./shared";

/** A note to tokenize: a tonal event with a MIDI number as `value` */
export type AnticipationNote = {
  /** A MIDI note number, 0 to 127 */
  value: number;
  /** In quarter notes from the start */
  start: TimeValue;
  /** In quarter notes */
  duration: TimeValue;
  /** The instrument, 0 to 127. Default 0. */
  program?: number;
  /** 0 to 15; 9 is drums (instrument 128). Default 0. */
  channel?: number;
  /** A note that never ended: a duration of 25 steps (a quarter of a second) */
  unclosed?: boolean;
};

/** A decoded note: positions in quarter notes, and in seconds */
export type AnticipationDecodedNote = {
  value: number;
  /** In quarter notes, from the seconds through the beat map */
  start: number;
  duration: number;
  /** 0 to 127 (0 for drums) */
  program: number;
  /** 9 for drums, else 0 */
  channel: number;
  /** The onset in seconds */
  time: number;
  /** The duration in seconds */
  timeDuration: number;
};

/**
 * The vocabulary of the Anticipatory Music Transformer (its `vocab.py`):
 * the offsets of each kind of id, the sizes, and the special ids. A note
 * is `TIME_OFFSET + onset`, `DUR_OFFSET + duration`, `NOTE_OFFSET + 128 ×
 * instrument + pitch`; controls (anticipated notes) are the same from
 * `ATIME_OFFSET`.
 */
export const VOCAB = Object.freeze({
  TIME_RESOLUTION: 100,
  MAX_TIME: 10000,
  MAX_DUR: 1000,
  MAX_INSTR: 129,
  MAX_PITCH: 128,
  MAX_NOTE: 16512,
  EVENT_OFFSET: 0,
  TIME_OFFSET: 0,
  DUR_OFFSET: 10000,
  NOTE_OFFSET: 11000,
  REST: 27512,
  CONTROL_OFFSET: 27513,
  ATIME_OFFSET: 27513,
  ADUR_OFFSET: 37513,
  ANOTE_OFFSET: 38513,
  SPECIAL_OFFSET: 55025,
  SEPARATOR: 55025,
  AUTOREGRESS: 55026,
  ANTICIPATE: 55027,
  VOCAB_SIZE: 55028,
  /** The duration of a note that never ends, in steps */
  UNCLOSED_DURATION: 25,
});

/** The instrument of drums (channel 9) */
const DRUMS = 128;

/**
 * The Anticipatory Music Transformer's arrival-time tokens of notes: three
 * ids a note, its onset in steps of 10 ms, its duration in steps of 10 ms
 * (at most 999; 25 for a note with `unclosed`) and `128 × instrument +
 * pitch`, where the instrument is the note's `program` and 128 for drums
 * (channel 9). Velocity isn't kept. Seconds come from the beat map
 * (default 120 quarter notes a minute) and are rounded half to even, as the
 * reference does. The notes keep the order given (`MidiFile.events` sorts
 * them by start, then pitch).
 *
 * Only these triples: the model's windows of 100 seconds, the anticipated
 * controls and the separators are the model's to add. An onset from 100
 * seconds overflows into the duration ids, as in the reference before its
 * windows. Notes that aren't valid are left out.
 *
 * @param notes - the notes (`MidiFile.events` gives them)
 * @param options - `beatMap` (`MidiFile.beatMap` of the file)
 * @returns the ids, three a note
 * @example
 * Anticipation.encode([{ value: 60, start: 1, duration: 1, program: 0 }]);
 * // => [50, 10050, 11060]
 */
export function encode(
  notes: AnticipationNote[],
  options: { beatMap?: BeatMap } = {},
): number[] {
  if (!Array.isArray(notes)) return [];
  const map = beatMapOf(options?.beatMap);
  const out: number[] = [];
  for (const n of notes) {
    if (!n || !Number.isInteger(n.value) || n.value < 0 || n.value > 127)
      continue;
    const start = frac(n.start);
    const duration = frac(n.duration);
    if (!start || !duration || start[0] < 0 || duration[0] < 0) continue;
    const on = toSeconds(map, start);
    const off = toSeconds(map, add(start, duration) ?? start);
    if (on === null || off === null) continue;
    const channel = isNumber(n.channel) ? n.channel : 0;
    const program = isNumber(n.program) ? n.program : 0;
    const instrument = channel === 9 ? DRUMS : program;
    if (!Number.isInteger(instrument) || instrument < 0 || instrument > 128)
      continue;
    const time = rint(VOCAB.TIME_RESOLUTION * on);
    const dur = n.unclosed
      ? VOCAB.UNCLOSED_DURATION
      : Math.min(rint(VOCAB.TIME_RESOLUTION * (off - on)), VOCAB.MAX_DUR - 1);
    out.push(
      VOCAB.TIME_OFFSET + time,
      VOCAB.DUR_OFFSET + dur,
      VOCAB.NOTE_OFFSET + VOCAB.MAX_PITCH * instrument + n.value,
    );
  }
  return out;
}

/**
 * The notes of arrival-time tokens: each triple of a time, a duration and a
 * note id, in the order given, with positions in quarter notes through the
 * beat map (default 120 quarter notes a minute) and the seconds as `time`
 * and `timeDuration`. Anticipated controls (`ATIME_OFFSET` and on) decode as
 * notes too; the separator, `REST` and what isn't a triple are skipped.
 * Drums are channel 9 (program 0).
 *
 * @param ids - the ids
 * @param options - `beatMap`
 * @returns the notes
 * @example
 * Anticipation.decode([50, 10050, 11060]);
 * // => [{ value: 60, start: 1, duration: 1, program: 0, channel: 0, time: 0.5, timeDuration: 0.5 }]
 */
export function decode(
  ids: number[],
  options: { beatMap?: BeatMap } = {},
): AnticipationDecodedNote[] {
  if (!Array.isArray(ids)) return [];
  const map = beatMapOf(options?.beatMap);
  const out: AnticipationDecodedNote[] = [];
  const V = VOCAB;
  for (let i = 0; i + 2 < ids.length;) {
    const [t, d, n] = [ids[i], ids[i + 1], ids[i + 2]];
    // the offsets of this triple: events, or anticipated controls
    const control = t >= V.ATIME_OFFSET && t < V.ADUR_OFFSET;
    const [to, dO, no] = control
      ? [V.ATIME_OFFSET, V.ADUR_OFFSET, V.ANOTE_OFFSET]
      : [V.TIME_OFFSET, V.DUR_OFFSET, V.NOTE_OFFSET];
    const ok =
      Number.isInteger(t) &&
      t - to >= 0 &&
      t - to < V.MAX_TIME &&
      d - dO >= 0 &&
      d - dO < V.MAX_DUR &&
      n - no >= 0 &&
      n - no < V.MAX_NOTE;
    if (!ok) {
      i += 1;
      continue;
    }
    i += 3;
    const note = n - no;
    const instrument = Math.floor(note / V.MAX_PITCH);
    const time = (t - to) / V.TIME_RESOLUTION;
    const timeDuration = (d - dO) / V.TIME_RESOLUTION;
    const start = toPosition(map, time);
    const end = toPosition(map, time + timeDuration);
    if (start === null || end === null) continue;
    out.push({
      value: note % V.MAX_PITCH,
      start,
      duration: end - start,
      program: instrument === DRUMS ? 0 : instrument,
      channel: instrument === DRUMS ? 9 : 0,
      time,
      timeDuration,
    });
  }
  return out;
}
