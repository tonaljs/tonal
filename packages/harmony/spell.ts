import { type Chart, chords as chartChords } from "@tonaljs/chart";
import { get as getChord } from "@tonaljs/chord";
import { note } from "@tonaljs/pitch-note";
import { keys as progressionKeys } from "@tonaljs/progression";
import { type TimeValue, toNumber } from "@tonaljs/time";
import { type AnalyzeBar, analyze } from "./analyze";
import {
  inWindow,
  isDiatonic,
  type KeyAt,
  mod,
  nameOf,
  pcOf,
  readKey,
  windowOf,
} from "./fifths";

/** What `Harmony.spell` reads: a note played in time. */
export type SpellEvent = {
  /** A MIDI number or a note name; other values are returned as they are */
  value: unknown;
  /** Where it starts, in quarter notes: a time value, or any number */
  start: TimeValue;
  /** How long it lasts, in quarter notes; 0 for a grace note */
  duration: TimeValue;
};

/** A key from a time on, as `MidiFile.keys` gives them. */
export type SpellKey = { value: string; start: TimeValue };

/** A chord symbol over time, as `Chart.chords` gives them. */
export type SpellChord = {
  value: string;
  start: TimeValue;
  duration: TimeValue;
};

/** The options of `Harmony.spell`. */
export type SpellOptions = {
  /** One key for every note: "Eb major", "C# minor" */
  key?: string;
  /** Keys over time, each from its `start` on (`MidiFile.keys(file)`) */
  keys?: SpellKey[];
  /** A chart: its chords, and its main key (by `Progression.keys`) */
  chart?: Chart;
  /** Chord symbols over time, if there's no chart */
  chords?: SpellChord[];
  /** For `Harmony.analyze`, when it finds the keys: one meter from 0 ("4/4") */
  meter?: string;
  /** For `Harmony.analyze`, when it finds the keys: the bars `{ start, meter }` */
  bars?: AnalyzeBar[];
};

/** How far after a note ends the next note of its line can start. */
const HORIZON = 2;

const num = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  return toNumber(v as TimeValue);
};

// a note to spell: its pitch class, and its midi number if it has an octave
type Read = {
  i: number;
  chroma: number;
  midi: number | null;
  start: number;
  duration: number;
};
function readNote(
  value: unknown,
): { chroma: number; midi: number | null } | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const midi = Math.round(value);
    return { chroma: mod(midi, 12), midi };
  }
  if (typeof value !== "string") return null;
  const n = note(value);
  if (n.empty) return null;
  return {
    chroma: n.chroma,
    midi: n.oct === undefined ? null : (n.midi as number),
  };
}

// spans that hold a time, from the latest start at or before it
type Span<T> = { start: number; value: T };
function walker<T>(spans: Span<T>[]) {
  let i = 0;
  return (t: number): Span<T> | undefined => {
    if (!spans.length) return undefined;
    while (i < spans.length - 1 && spans[i + 1].start <= t) i++;
    return spans[i];
  };
}

/**
 * Spell notes in time: MIDI numbers (or note names, spelled again) to note
 * names that depend on the music, so 61 is C#4 in A major, Db4 in Ab major,
 * and C#4 in C major when it goes up to D. The same events come back, in
 * their order, with `value` spelled ("C#4"; a pitch class without octave
 * stays without) and every other field kept; an event whose value isn't a
 * note is returned as it is.
 *
 * Each note is spelled in the key at its start, by three rules, the first
 * that applies:
 *
 * 1. with chords (`chart` or `chords`), a note outside the key's scale that
 *    is a tone of the chord sounding at its start takes the chord's
 *    spelling (D7's F# in C major);
 * 2. a note outside the key's scale whose next note in its line (the
 *    nearest pitch within a whole tone, at the next onsets up to 2 quarter
 *    notes after it ends) is a semitone higher is spelled a diatonic
 *    semitone below it, as its leading tone (G# to A in C major, not Ab);
 * 3. the key's window, as `Midi.midiToNoteName` with `key`: the notes of the
 *    key's scale as the scale spells them, and the others from the flat 6th
 *    to the sharp 1st in major, from the flat 2nd to the sharp 4th in minor.
 *
 * The keys come from, in order: `key` (one key for every note), `keys` (each
 * from its start; before the first, the first), the main key of a `chart`
 * or of `chords` (the most common of `Progression.keys` over them, by
 * duration: a tune's ii–Vs don't change how it's written), else the keys
 * over time that `Harmony.analyze` finds (with `meter` or `bars`), spelled
 * as a whole: a key can be spelled 12 fifths away (F# or Gb major), and the
 * spellings minimise the accidentals of each key's signature times its
 * duration plus 32 for each fifth a key change moves, so a short
 * tonicization stays near its neighbours (Gb major inside Db major) and a
 * long section takes the fewer accidentals. The key signatures of a MIDI
 * file are often wrong (a default C major): pass them as `keys` only when
 * you trust them.
 *
 * On spelled scores, the share of notes right with no options: 91% on
 * piano music from Bach to Scriabin, 98.4% on Mozart, Beethoven, Chopin and
 * Dvořák, 99% on lead-sheet melodies, 90% on piano performances (played
 * MIDI matched to their scores). With the tunes' chord symbols, 97% on
 * transcribed jazz walking bass lines (94% without). A chord alone has its
 * own rules: `Chord.spell`.
 *
 * Sources: the three rules (notes close on the line of fifths, chromatic
 * notes that move by step, harmony) follow David Temperley, *The Cognition
 * of Basic Musical Structures* (2001), chapter 5; the windows and weights
 * were measured on spelled scores.
 *
 * @param events - notes `{ value, start, duration }`: MIDI numbers or note
 * names, positions in quarter notes (fractions, or any number)
 * @param options - `key`, `keys`, `chart` or `chords`; `meter` or `bars` for `Harmony.analyze`
 * @returns the same events, with the notes spelled
 * @example
 * const notes = [60, 62, 64, 66, 67, 68, 69].map((value, i) => ({
 *   value,
 *   start: i,
 *   duration: 1,
 * }));
 * Harmony.spell(notes).map((n) => n.value);
 * // => ["C4", "D4", "E4", "F#4", "G4", "G#4", "A4"]
 * Harmony.spell(notes, { key: "Eb major" }).map((n) => n.value);
 * // => ["C4", "D4", "E4", "F#4", "G4", "Ab4", "A4"]
 * const keys = [{ value: "A major", start: 0 }, { value: "Ab major", start: 2 }];
 * const cs = [61, 61, 61].map((value, i) => ({ value, start: i, duration: 1 }));
 * Harmony.spell(cs, { keys }).map((n) => n.value); // => ["C#4", "C#4", "Db4"]
 */
export function spell<T extends SpellEvent>(
  events: T[],
  options: SpellOptions = {},
): (Omit<T, "value"> & { value: T["value"] | string })[] {
  if (!Array.isArray(events)) return [];
  const o: SpellOptions = options && typeof options === "object" ? options : {};

  // the notes, in time order
  const notes: Read[] = [];
  events.forEach((ev, i) => {
    if (ev === null || typeof ev !== "object") return;
    const n = readNote(ev.value);
    const start = num(ev.start);
    if (!n || start === null) return;
    const d = num(ev.duration);
    notes.push({ i, ...n, start, duration: d !== null && d > 0 ? d : 0 });
  });
  notes.sort((a, b) => a.start - b.start || a.i - b.i);

  // the chords, if any
  const chordSpans: { value: string; start: number; duration: number }[] = [];
  const given =
    o.chart && typeof o.chart === "object"
      ? chartChords(o.chart)
      : Array.isArray(o.chords)
        ? o.chords
        : [];
  for (const c of given) {
    if (!c || typeof c !== "object" || typeof c.value !== "string") continue;
    const start = num(c.start);
    const duration = num(c.duration);
    if (start === null) continue;
    chordSpans.push({ value: c.value, start, duration: duration ?? 0 });
  }
  chordSpans.sort((a, b) => a.start - b.start);

  // the keys over time
  const keyAt = walker(keysOf(o, events, chordSpans));
  const keys = notes.map((n) => keyAt(n.start)?.value ?? C_MAJOR);
  const base = notes.map((n, j) => inWindow(n.chroma, windowOf(keys[j])));

  // 1. chord tones outside the key
  const byChord = new Array<number | undefined>(notes.length);
  if (chordSpans.length) {
    const chordAt = walker(
      chordSpans.map((c) => ({
        start: c.start,
        value: getChord(c.value).notes.map((n) => note(n)),
      })),
    );
    notes.forEach((n, j) => {
      if (isDiatonic(base[j], keys[j])) return;
      const c = chordAt(n.start);
      if (!c || c.start > n.start) return;
      const tone = c.value.find((t) => !t.empty && t.chroma === n.chroma);
      if (tone) byChord[j] = tone.coord[0];
    });
  }

  // 2. a chromatic note that rises a semitone to the next note of its line
  const byVoice = new Array<number | undefined>(notes.length);
  const onsets: number[] = [];
  const at: number[][] = [];
  const onsetOf = new Array<number>(notes.length);
  notes.forEach((n, j) => {
    if (onsets[onsets.length - 1] !== n.start) {
      onsets.push(n.start);
      at.push([]);
    }
    at[at.length - 1].push(j);
    onsetOf[j] = at.length - 1;
  });
  notes.forEach((n, j) => {
    if (n.midi === null || isDiatonic(base[j], keys[j])) return;
    const until = n.start + n.duration + HORIZON;
    for (let g = onsetOf[j] + 1; g < onsets.length && onsets[g] <= until; g++) {
      let best: number | undefined;
      let dist = Infinity;
      for (const k of at[g]) {
        const m = notes[k].midi;
        if (m === null) continue;
        const d = Math.abs(m - n.midi);
        if (d <= 2 && d < dist) {
          best = k;
          dist = d;
        }
      }
      if (best === undefined) continue;
      if ((notes[best].midi as number) - n.midi === 1)
        byVoice[j] = (byChord[best] ?? base[best]) + 5;
      break;
    }
  });

  const out: (Omit<T, "value"> & { value: T["value"] | string })[] =
    events.slice();
  notes.forEach((n, j) => {
    const fifths = byChord[j] ?? byVoice[j] ?? base[j];
    out[n.i] = {
      ...events[n.i],
      value: n.midi === null ? pcOf(fifths) : nameOf(fifths, n.midi),
    };
  });
  return out;
}

const C_MAJOR: KeyAt = { tonic: 0, minor: false };

function keysOf(
  o: SpellOptions,
  events: SpellEvent[],
  chords: { value: string; start: number; duration: number }[],
): Span<KeyAt>[] {
  // one key
  const key = readKey(o.key);
  if (key) return [{ start: -Infinity, value: key }];
  // keys from a time on
  if (Array.isArray(o.keys)) {
    const spans: Span<KeyAt>[] = [];
    for (const k of o.keys) {
      if (!k || typeof k !== "object") continue;
      const value = readKey(k.value);
      const start = num(k.start);
      if (value && start !== null) spans.push({ start, value });
    }
    spans.sort((a, b) => a.start - b.start);
    if (spans.length)
      return [{ ...spans[0], start: -Infinity }, ...spans.slice(1)];
  }
  // the main key of the chords
  if (chords.length) {
    const ks = progressionKeys(
      chords.map((c, i) => ({ value: c.value, duration: c.duration, bar: i })),
    );
    const total = new Map<string, number>();
    ks.forEach((k, i) => {
      if (k) total.set(k, (total.get(k) ?? 0) + chords[i].duration);
    });
    let main = "";
    for (const [k, d] of total)
      if (!main || d > (total.get(main) ?? 0)) main = k;
    const value = readKey(main);
    if (value) return [{ start: -Infinity, value }];
  }
  // the keys Harmony.analyze finds, spelled as a whole
  const placed =
    o.chart && typeof o.chart === "object"
      ? { chart: o.chart }
      : { meter: o.meter, bars: o.bars };
  let found = analyze(events, placed).keys;
  // options that aren't valid (bars off the grid): one 4/4 from 0
  if (!found.length) found = analyze(events).keys;
  // Harmony.analyze spells its keys as a whole
  return found.map((k, i) => ({
    start: i === 0 ? -Infinity : (toNumber(k.start) as number),
    value: readKey(k.value) as KeyAt,
  }));
}
