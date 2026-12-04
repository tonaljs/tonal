import { type Chart, unroll } from "@tonaljs/chart";
import { note } from "@tonaljs/pitch-note";
import {
  add,
  compare,
  type Fraction,
  fraction,
  type Meter,
  meter as meterOf,
  metricWeight,
  mul,
  sub,
  type TimeValue,
  toNumber,
} from "@tonaljs/time";
import {
  type HarmonyWeights,
  type KeyInfo,
  keyInfo,
  modelOf,
  priorsOf,
  readNote,
  rootIn,
  typesOf,
  type Vocabulary,
  weightsOf,
} from "./model";
import { pcOf, respellKeys } from "./fifths";

/** What `Harmony.analyze` reads: a note played in time. */
export type AnalyzeEvent = {
  /** A note name with octave or a MIDI number; other values are left out */
  value: unknown;
  /** Where it starts, in quarter notes: a time value, or any number */
  start: TimeValue;
  /** How long it lasts, in quarter notes: a time value, or any number */
  duration: TimeValue;
};

/** A bar for `Harmony.analyze`: where it starts and its meter. */
export type AnalyzeBar = { start: TimeValue; meter: string };

/** The options of `Harmony.analyze`. */
export type AnalyzeOptions = {
  /** The meter of every bar, from 0, when there's no `bars` or `chart`. Default "4/4". */
  meter?: string;
  /** The bars as played, `{ start, meter }` (what `Chart.unroll` gives) */
  bars?: AnalyzeBar[];
  /** A chart: its bars as played once (`Chart.unroll`) */
  chart?: Chart;
  /** A frame a beat (the meter's lower note) or a half beat. Default "beat". */
  frames?: "beat" | "half";
  /** A fixed key, like "F major" or "D minor": no key search */
  key?: string;
  /** The chord types to choose from: a vocabulary name or type names. Default "sevenths". */
  vocabulary?: Vocabulary;
  /** The weights of the model (see `Harmony.defaultWeights`) */
  weights?: Partial<HarmonyWeights>;
};

/** A chord or a key over a span of time. */
export type HarmonySpan = {
  /** A chord symbol ("Dm7") or a key ("C major") */
  value: string;
  /** Where it starts, in quarter notes */
  start: Fraction;
  /** How long it lasts, in quarter notes */
  duration: Fraction;
};

/** The chords and the keys `Harmony.analyze` finds. */
export type Harmony = { chords: HarmonySpan[]; keys: HarmonySpan[] };

/** The most frames `Harmony.analyze` takes (a frame a beat, or half a beat). */
const MAX_FRAMES = 100_000;

// Temperley's key profiles (Kostka and Payne), as Key.detect's default
const PROFILE = {
  major: [
    0.748, 0.06, 0.488, 0.082, 0.67, 0.46, 0.096, 0.715, 0.104, 0.366, 0.057,
    0.4,
  ],
  minor: [
    0.712, 0.084, 0.474, 0.618, 0.049, 0.46, 0.105, 0.747, 0.404, 0.067, 0.133,
    0.33,
  ],
};

type Bar = { start: Fraction; s: number; meter: Meter };
type Frame = {
  start: Fraction;
  end: Fraction;
  s: number;
  e: number;
  weight: number;
};
type Played = {
  pc: number;
  height: number | null;
  s: number;
  e: number;
  w: number;
};

const EMPTY = (): Harmony => ({ chords: [], keys: [] });

/**
 * Find the chords and the keys of some notes over time. The music is cut in
 * frames, one a beat (the meter's lower note: a quarter in 4/4, an eighth in
 * 6/8), and each frame gets a chord of the vocabulary and a key, the pair
 * that explains the whole piece best (Viterbi over the 24 keys × the chords).
 * It adds up, per frame:
 *
 * - the chord model of `Harmony.match`, with each note weighed by how long
 *   it sounds in the frame times its onset's metric weight (`Time.metricWeight`,
 *   to 1/48 of a quarter) to the power `onset` (a note on a weak place is more
 *   often a passing tone), and the bass (the lowest note that sounds half the
 *   frame or starts with it, else the lowest) by its own metric weight to the
 *   power `bassOnset`;
 * - Temperley's key profile on the same weights, times `key`;
 *
 * and, when a chord starts, how it fits the key: a diatonic chord is free
 * (in minor, of the natural, harmonic or melodic scale) and the tonic chord
 * gains `tonic`; an applied dominant (a major or dominant seventh chord a
 * fifth above a major or minor triad of the key) or leading-tone chord (a
 * diminished, diminished seventh or half-diminished chord a semitone below
 * one) costs `applied`, a chord of the parallel key `borrowed`, anything
 * else `chromatic`. A chord change costs `change` plus `changeOffBeat` per
 * level below the downbeat (cheaper on strong beats), a key change
 * `keyChange`. Everything counts per quarter note, so 6/8 and 4/4 weigh the
 * same music the same.
 *
 * The bars come from `bars` (as `Chart.unroll` gives them), a `chart`, or
 * one `meter` from 0 ("4/4"); after the last bar, bars of its meter go on.
 * A bar's start can be any number: a float off the grid of 1/1024 (32 / 3,
 * after a triplet) is read as the nearest fraction in thirds, fifths or
 * sevenths of 1/1024, else rounded to 1/1024. A
 * first bar shorter than its meter, or than the bar after it, is a pickup:
 * its places are weighed as the end of a full bar of the next bar's meter.
 *
 * Consecutive frames with the same chord are one span, and so are keys.
 * Spans start at the beat of the first note and tile the music to the end
 * of the beat where the last note ends; a beat with no notes keeps the chord
 * before. The keys are spelled as a whole: a key can be spelled 12 fifths
 * away (F# or Gb major), and the spellings minimise the accidentals of each
 * key's signature times its duration plus 32 for each fifth a key change
 * moves, so a short key stays near its neighbours (Gb major inside Db major,
 * not F# major) and a long one takes the fewer accidentals; a fixed `key`
 * keeps its spelling. Roots are spelled in the key found: in its scale
 * (minor: natural, then harmonic and melodic), an applied chord from the
 * chord it leads to (in C major, A7 and F#dim7), else with the signature's
 * accidentals (Bb7 in F major, never A#7). It returns `{ chords: [], keys: [] }` when there
 * are no notes, an option isn't valid, or there would be more than 100,000
 * frames.
 *
 * Sources: David Temperley, *Music and Probability* (2007), the key profiles
 * from the excerpts of Kostka and Payne's *Tonal Harmony*; the chord
 * tensions are those of `Chord.tensions`.
 *
 * @param events - notes `{ value, start, duration }`: a note name with octave
 * or a MIDI number, positions in quarter notes (fractions, or any number)
 * @param options - `meter`, `bars` or `chart`; `frames`, `key`, `vocabulary`, `weights`
 * @returns `{ chords, keys }`, spans `{ value, start, duration }`
 * @example
 * const chord = (notes, start) =>
 *   notes.map((value) => ({ value, start, duration: 4 }));
 * const notes = [
 *   ...chord(["D3", "F4", "A4", "C5"], 0),
 *   ...chord(["G2", "F4", "B4", "D5"], 4),
 *   ...chord(["C3", "E4", "G4", "B4"], 8),
 * ];
 * const { chords, keys } = Harmony.analyze(notes, { meter: "4/4" });
 * chords.map((c) => c.value); // => ["Dm7", "G7", "Cmaj7"]
 * chords[1].start; // => [4, 1]
 * keys; // => [{ value: "C major", start: [0, 1], duration: [12, 1] }]
 */
export function analyze(
  events: AnalyzeEvent[],
  options: AnalyzeOptions = {},
): Harmony {
  if (!Array.isArray(events) || options === null || typeof options !== "object")
    return EMPTY();
  const w = weightsOf(options.weights);
  const types = typesOf(options.vocabulary);
  const split =
    options.frames === undefined || options.frames === "beat"
      ? 1
      : options.frames === "half"
        ? 2
        : 0;
  const keys = keysOf(options.key);
  if (!w || !types || !split || !keys) return EMPTY();

  // the notes, as numbers
  const notes: Played[] = [];
  for (const ev of events) {
    if (ev === null || typeof ev !== "object") continue;
    const n = readNote(ev.value);
    const s = num(ev.start);
    const d = num(ev.duration);
    if (!n || s === null || d === null || d <= 0) continue;
    notes.push({ pc: n.pc, height: n.height, s, e: s + d, w: 1 });
  }
  if (!notes.length) return EMPTY();
  notes.sort((a, b) => a.s - b.s);
  const first = notes[0].s;
  const end = notes.reduce((m, n) => Math.max(m, n.e), -Infinity);

  const bars = barsOf(options, end);
  if (!bars) return EMPTY();
  const frames = framesOf(bars, split, Math.max(first, 0), end);
  if (!frames || !frames.length) return EMPTY();

  const { chords, logIn, logBass } = modelOf(types, w);
  const C = chords.length;
  const K = keys.length;
  const S = K * C;
  const F = frames.length;
  const prior = priorsOf(chords, keys, w);
  const logKey = new Float64Array(K * 12);
  keys.forEach((key, k) => {
    const prof = key.minor ? PROFILE.minor : PROFILE.major;
    const sum = prof.reduce((a, b) => a + b, 0);
    for (let pc = 0; pc < 12; pc++)
      logKey[k * 12 + pc] = Math.log(prof[(pc - key.tonic + 12) % 12] / sum);
  });

  // the evidence of each frame
  const weightAt = weigher(bars);
  for (const n of notes) n.w = weightAt(n.s) ** w.onset;
  const chordE = new Float64Array(F * C);
  const keyE = new Float64Array(F * K);
  const maxLen = notes.reduce((m, n) => Math.max(m, n.e - n.s), 0);
  const pcw = new Float64Array(12);
  let j0 = 0;
  for (let f = 0; f < F; f++) {
    const { s: start, e: fe } = frames[f];
    const len = fe - start;
    pcw.fill(0);
    while (j0 < notes.length && notes[j0].s < start - maxLen) j0++;
    let bass = -1;
    let bassH = Infinity;
    let bassW = 1;
    let lowest = -1;
    let lowestH = Infinity;
    let lowestW = 1;
    let total = 0;
    for (let j = j0; j < notes.length && notes[j].s < fe; j++) {
      const n = notes[j];
      const ov = Math.min(fe, n.e) - Math.max(start, n.s);
      if (ov <= 1e-9) continue;
      const x = ov * n.w;
      pcw[n.pc] += x;
      total += x;
      if (n.height === null) continue;
      if (n.height < lowestH) {
        lowestH = n.height;
        lowest = n.pc;
        lowestW = weightAt(Math.max(n.s, start));
      }
      if ((ov >= len / 2 || Math.abs(n.s - start) < 1e-6) && n.height < bassH) {
        bassH = n.height;
        bass = n.pc;
        bassW = weightAt(Math.max(n.s, start));
      }
    }
    if (total <= 0) continue;
    if (bass < 0) {
      bass = lowest;
      bassW = lowestW;
    }
    const bassScale = bass < 0 ? 0 : w.bass * bassW ** w.bassOnset;
    for (let pc = 0; pc < 12; pc++) pcw[pc] /= total;
    for (let i = 0; i < C; i++) {
      let e = 0;
      for (let pc = 0; pc < 12; pc++)
        if (pcw[pc] > 0) e += pcw[pc] * logIn[i * 12 + pc];
      if (bassScale > 0) e += bassScale * logBass[i * 12 + bass];
      chordE[f * C + i] = len * e;
    }
    for (let k = 0; k < K; k++) {
      let e = 0;
      for (let pc = 0; pc < 12; pc++)
        if (pcw[pc] > 0) e += pcw[pc] * logKey[k * 12 + pc];
      keyE[f * K + k] = len * w.key * e;
    }
  }

  // Viterbi over key × chord. The best way into a state is to stay, to
  // change the chord in the key (from the key's best other chord), the key
  // with the chord (from the chord's best other key), or both (from the best
  // state of another key): O(states) a frame.
  let V = new Float64Array(S);
  let N = new Float64Array(S);
  const choice = new Uint8Array(F * S);
  const T = 2 * K + 2 * C + 2;
  const tables = new Int32Array(F * T);
  for (let s = 0; s < S; s++) {
    const k = Math.floor(s / C);
    V[s] = prior[s] + chordE[s % C] + keyE[k];
  }
  for (let f = 1; f < F; f++) {
    const cc = w.change + w.changeOffBeat * -Math.log2(frames[f].weight);
    const t0 = f * T;
    // per key its two best chords, per chord its two best keys
    for (let k = 0; k < K; k++) {
      let a = -1;
      let b = -1;
      for (let i = 0; i < C; i++) {
        const v = V[k * C + i];
        if (a < 0 || v > V[k * C + a]) {
          b = a;
          a = i;
        } else if (b < 0 || v > V[k * C + b]) b = i;
      }
      tables[t0 + k] = a;
      tables[t0 + K + k] = b;
    }
    for (let i = 0; i < C; i++) {
      let a = -1;
      let b = -1;
      for (let k = 0; k < K; k++) {
        const v = V[k * C + i];
        if (a < 0 || v > V[a * C + i]) {
          b = a;
          a = k;
        } else if (b < 0 || v > V[b * C + i]) b = k;
      }
      tables[t0 + 2 * K + i] = a;
      tables[t0 + 2 * K + C + i] = b;
    }
    // the two keys with the best states
    let g1 = -1;
    let g2 = -1;
    for (let k = 0; k < K; k++) {
      const v = V[k * C + tables[t0 + k]];
      if (g1 < 0 || v > V[g1 * C + tables[t0 + g1]]) {
        g2 = g1;
        g1 = k;
      } else if (g2 < 0 || v > V[g2 * C + tables[t0 + g2]]) g2 = k;
    }
    tables[t0 + T - 2] = g1;
    tables[t0 + T - 1] = g2;
    for (let k = 0; k < K; k++) {
      const gk = g1 !== k ? g1 : g2;
      const anyKeyV =
        gk < 0 ? -Infinity : V[gk * C + tables[t0 + gk]] - w.keyChange - cc;
      const b1 = tables[t0 + k];
      for (let i = 0; i < C; i++) {
        const s = k * C + i;
        let best = V[s];
        let from = 0;
        const ci = b1 !== i ? b1 : tables[t0 + K + k];
        if (ci >= 0) {
          const v = V[k * C + ci] - cc + prior[s];
          if (v > best) {
            best = v;
            from = 1;
          }
        }
        const a = tables[t0 + 2 * K + i];
        const ki = a !== k ? a : tables[t0 + 2 * K + C + i];
        if (ki >= 0) {
          const v = V[ki * C + i] - w.keyChange + prior[s];
          if (v > best) {
            best = v;
            from = 2;
          }
        }
        const v3 = anyKeyV + prior[s];
        if (v3 > best) {
          best = v3;
          from = 3;
        }
        N[s] = best + chordE[f * C + i] + keyE[f * K + k];
        choice[f * S + s] = from;
      }
    }
    [V, N] = [N, V];
  }
  let s = 0;
  for (let i = 1; i < S; i++) if (V[i] > V[s]) s = i;
  const chordOf = new Int32Array(F);
  const keyOf = new Int32Array(F);
  for (let f = F - 1; f >= 0; f--) {
    const k = Math.floor(s / C);
    const i = s % C;
    chordOf[f] = i;
    keyOf[f] = k;
    if (f === 0) break;
    const t0 = f * T;
    const from = choice[f * S + s];
    if (from === 1) {
      const b1 = tables[t0 + k];
      s = k * C + (b1 !== i ? b1 : tables[t0 + K + k]);
    } else if (from === 2) {
      const a = tables[t0 + 2 * K + i];
      s = (a !== k ? a : tables[t0 + 2 * K + C + i]) * C + i;
    } else if (from === 3) {
      const g1 = tables[t0 + T - 2];
      const gk = g1 !== k ? g1 : tables[t0 + T - 1];
      s = gk * C + tables[t0 + gk];
    }
  }

  // the keys spelled as a whole (Db major then Gb major, not F# major), and
  // the chords' roots in them; a fixed key keeps its spelling
  const spelled = new Array<KeyInfo>(F);
  if (options.key !== undefined) spelled.fill(keys[0]);
  else {
    const runs: { k: number; f0: number; f1: number }[] = [];
    for (let f = 0; f < F; f++) {
      const last = runs[runs.length - 1];
      if (last && last.k === keyOf[f]) last.f1 = f;
      else runs.push({ k: keyOf[f], f0: f, f1: f });
    }
    const tonics = respellKeys(
      runs.map((r) => ({
        tonic: note(keys[r.k].name).coord[0],
        minor: keys[r.k].minor,
        duration: frames[r.f1].e - frames[r.f0].s,
      })),
    );
    const infos = new Map<string, KeyInfo>();
    runs.forEach((r, i) => {
      const name = pcOf(tonics[i]);
      const id = `${r.k} ${name}`;
      let info = infos.get(id);
      if (!info) {
        info = keyInfo(r.k, name);
        infos.set(id, info);
      }
      spelled.fill(info, r.f0, r.f1 + 1);
    });
  }

  // spans
  const spans = (
    of: Int32Array,
    value: (f: number) => string,
  ): HarmonySpan[] => {
    const out: HarmonySpan[] = [];
    let f0 = 0;
    for (let f = 1; f <= F; f++) {
      if (f < F && of[f] === of[f0]) continue;
      const start = frames[f0].start;
      out.push({
        value: value(f0),
        start,
        duration: sub(frames[f - 1].end, start) as Fraction,
      });
      f0 = f;
    }
    return out;
  };
  return {
    chords: spans(chordOf, (f) => {
      const c = chords[chordOf[f]];
      return `${rootIn(spelled[f], c)}${c.symbol}`;
    }),
    keys: spans(keyOf, (f) => {
      const k = spelled[f];
      return `${k.name} ${k.minor ? "minor" : "major"}`;
    }),
  };
}

const num = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  return toNumber(v as TimeValue);
};

// the keys to search: all 24, or the one of the `key` option
let ALL_KEYS: KeyInfo[] | null = null;
function keysOf(key: string | undefined): KeyInfo[] | null {
  if (key === undefined)
    return (ALL_KEYS ??= Array.from({ length: 24 }, (_, i) => keyInfo(i)));
  if (typeof key !== "string") return null;
  const m = /^\s*(\S+)\s+(major|minor)\s*$/.exec(key);
  const tonic = m ? note(m[1]) : null;
  if (!m || !tonic || tonic.empty || tonic.oct !== undefined) return null;
  return [keyInfo(tonic.chroma + (m[2] === "minor" ? 12 : 0), tonic.pc)];
}

// a bar's start: a time value; a number off the grid of 1/1024 (a float read
// from a score, 32 / 3 after a triplet) as the nearest fraction in thirds,
// fifths or sevenths of 1/1024, else rounded to 1/1024
function barStart(value: unknown): Fraction | null {
  if (typeof value !== "number") return fraction(value as TimeValue);
  if (!Number.isFinite(value)) return null;
  const exact = fraction(value);
  if (exact) return exact;
  for (const d of [3072, 5120, 7168]) {
    const n = Math.round(value * d);
    if (Math.abs(n / d - value) <= 1e-9 * Math.max(1, Math.abs(value)))
      return fraction([n, d]);
  }
  return fraction([Math.round(value * 1024), 1024]);
}

// the bars from the options, from before 0 to past the end
function barsOf(options: AnalyzeOptions, end: number): Bar[] | null {
  let given: { start: unknown; meter: unknown }[];
  if (options.chart !== undefined) {
    const chart = options.chart;
    if (!chart || typeof chart !== "object" || chart.empty) return null;
    given = unroll(chart);
  } else if (options.bars !== undefined) {
    if (!Array.isArray(options.bars)) return null;
    given = options.bars;
  } else given = [{ start: 0, meter: options.meter ?? "4/4" }];
  if (!given.length) return null;
  const bars: Bar[] = [];
  for (const b of given) {
    if (!b || typeof b !== "object") return null;
    const start = barStart(b.start);
    const m = typeof b.meter === "string" ? meterOf(b.meter) : null;
    if (!start || !m || m.empty || compare(m.bar, 0) <= 0) return null;
    bars.push({ start, s: toNumber(start) as number, meter: m });
  }
  bars.sort((a, b) => compare(a.start, b.start));
  // a pickup: weighed as the end of a full bar
  if (bars.length > 1) {
    const [a, b] = bars;
    const len = sub(b.start, a.start) as Fraction;
    const meter =
      compare(len, a.meter.bar) < 0
        ? a.meter
        : compare(len, b.meter.bar) < 0
          ? b.meter
          : null;
    if (meter) {
      const start = sub(b.start, meter.bar) as Fraction;
      bars[0] = { start, s: toNumber(start) as number, meter };
    }
  }
  // full bars of the first meter before it, of the last meter after it
  for (let i = 0; bars[0].s > 0 && i < MAX_FRAMES; i++) {
    const start = sub(bars[0].start, bars[0].meter.bar) as Fraction;
    bars.unshift({ start, s: toNumber(start) as number, meter: bars[0].meter });
  }
  for (let i = 0; i < MAX_FRAMES; i++) {
    const last = bars[bars.length - 1];
    const start = add(last.start, last.meter.bar) as Fraction;
    const s = toNumber(start) as number;
    if (s >= end) break;
    bars.push({ start, s, meter: last.meter });
  }
  return bars;
}

// the frames of the bars that hold the notes, from the frame of `from`
function framesOf(
  bars: Bar[],
  split: number,
  from: number,
  end: number,
): Frame[] | null {
  const out: Frame[] = [];
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const next =
      i + 1 < bars.length
        ? bars[i + 1].start
        : (add(bar.start, bar.meter.bar) as Fraction);
    const nextN = toNumber(next) as number;
    if (nextN <= from || bar.s >= end) continue;
    const beat = mul(bar.meter.beat, [1, split]) as Fraction;
    for (
      let p = bar.start;
      compare(p, next) < 0;
      p = add(p, beat) as Fraction
    ) {
      const start = compare(p, 0) < 0 ? ([0, 1] as Fraction) : p;
      const e = add(p, beat) as Fraction;
      const fe = compare(e, next) < 0 ? e : next;
      const s = toNumber(start) as number;
      const en = toNumber(fe) as number;
      if (en <= s + 1e-9 || en <= from || s >= end) continue;
      if (out.length >= MAX_FRAMES) return null;
      const weight =
        metricWeight(sub(start, bar.start) as Fraction, bar.meter) ?? 1 / 64;
      out.push({ start, end: fe, s, e: en, weight });
    }
  }
  return out;
}

// the metric weight of a position, rounded to 1/48 of a quarter in its bar
const WEIGHTS = new Map<string, number>();
function weigher(bars: Bar[]) {
  return (p: number): number => {
    let lo = 0;
    let hi = bars.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (bars[m].s <= p + 1e-9) lo = m;
      else hi = m - 1;
    }
    const bar = bars[lo];
    const n = Math.max(0, Math.round((p - bar.s) * 48));
    const id = `${bar.meter.name}:${n}`;
    let w = WEIGHTS.get(id);
    if (w === undefined) {
      w = metricWeight([n, 48], bar.meter) ?? 1 / 64;
      if (WEIGHTS.size < 10_000) WEIGHTS.set(id, w);
    }
    return w;
  };
}
