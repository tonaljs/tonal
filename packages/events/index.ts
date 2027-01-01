import type { Chart, PlayedBar, UnrollOptions } from "@tonaljs/chart";
import { unroll as unrollChart } from "@tonaljs/chart";
import type { Fraction, TimeValue } from "@tonaljs/time";
import { add, compare, fraction, meter, sub } from "@tonaljs/time";

/**
 * Something played in time: what it holds (`value`: a note name, a chord
 * symbol…), where it starts and how long it lasts, in quarter notes as exact
 * fractions. Any other field is kept by every function of this module.
 */
export type Event<V = string> = {
  value: V;
  /** Where it starts, in quarter notes */
  start: Fraction;
  /** How long it lasts, in quarter notes (0 for a grace note) */
  duration: Fraction;
};

/** Anything with a `start` and a `duration`: the events this module takes. */
export type Timed = { start: Fraction; duration: Fraction };

/** A chord with the events that start while it plays (`Events.byChord`). */
export type ChordSpan<C extends Timed, E extends Timed> = C & {
  /** The events that start in the chord's span, with `at` from its start */
  events: (E & { at: Fraction })[];
};

/** An event placed on the played form of a chart (`Events.unroll`). */
export type PlayedEvent<E extends Timed> = E & {
  /** The index of its bar in the played form, as in `Chart.chords` */
  bar: number;
};

const valid = (e: Timed) =>
  e !== null &&
  typeof e === "object" &&
  fraction(e.start) !== null &&
  fraction(e.duration) !== null &&
  compare(e.duration, 0) >= 0;

const byStart = (a: Timed, b: Timed) => compare(a.start, b.start);

const list = <E extends Timed>(events: E[]): E[] =>
  Array.isArray(events) ? events.filter(valid) : [];

/**
 * Get where an event ends: its start plus its duration, in quarter notes.
 * It returns `null` if the event isn't valid.
 *
 * @param event - an event with a `start` and a `duration`
 * @returns the end, as a fraction, or null
 * @example
 * Events.end({ value: "C4", start: [1, 1], duration: [1, 2] }) // => [3, 2]
 */
export function end(event: Timed): Fraction | null {
  return event && valid(event) ? add(event.start, event.duration) : null;
}

/**
 * Sort events by start. Events that start together keep their order, so
 * sorting twice gives the same list. It returns a new list; events that
 * aren't valid (no start, or a negative duration) are left out.
 *
 * @param events - the events
 * @returns the events sorted by start
 * @example
 * Events.sort([
 *   { value: "E4", start: [1, 1], duration: [1, 1] },
 *   { value: "C4", start: [0, 1], duration: [1, 1] },
 * ]).map((e) => e.value) // => ["C4", "E4"]
 */
export function sort<E extends Timed>(events: E[]): E[] {
  return list(events).sort(byStart);
}

/**
 * Get the events that start in a range of positions, from `start` (included)
 * to `end` (not included), so two ranges next to each other never give the
 * same event twice. An event that started before the range isn't in it, even
 * if it's still sounding (see `Events.soundingAt`). Grace notes (duration 0)
 * are found by their start. It returns `[]` if a position isn't valid.
 *
 * @param events - the events
 * @param start - the first position of the range, in quarter notes
 * @param end - the position after the range
 * @returns the events that start in the range, in their order
 * @example
 * const events = [
 *   { value: "C4", start: [0, 1], duration: [2, 1] },
 *   { value: "E4", start: [2, 1], duration: [2, 1] },
 * ];
 * Events.inRange(events, 0, 2).map((e) => e.value) // => ["C4"]
 * Events.inRange(events, 1, 4).map((e) => e.value) // => ["E4"]
 */
export function inRange<E extends Timed>(
  events: E[],
  start: TimeValue,
  end: TimeValue,
): E[] {
  if (fraction(start) === null || fraction(end) === null) return [];
  return list(events).filter(
    (e) => compare(e.start, start) >= 0 && compare(e.start, end) < 0,
  );
}

/**
 * Get the events sounding at a position: those that started at it or before,
 * and end after it. A span is half-open, so an event that ends at the
 * position isn't sounding, and a grace note (duration 0) never is. It returns
 * `[]` if the position isn't valid.
 *
 * @param events - the events
 * @param position - the position, in quarter notes
 * @returns the events sounding there, in their order
 * @example
 * const events = [
 *   { value: "C4", start: [0, 1], duration: [2, 1] },
 *   { value: "E4", start: [1, 1], duration: [2, 1] },
 * ];
 * Events.soundingAt(events, [3, 2]).map((e) => e.value) // => ["C4", "E4"]
 * Events.soundingAt(events, 2).map((e) => e.value) // => ["E4"]
 */
export function soundingAt<E extends Timed>(
  events: E[],
  position: TimeValue,
): E[] {
  if (fraction(position) === null) return [];
  return list(events).filter(
    (e) =>
      compare(e.start, position) <= 0 &&
      compare(position, add(e.start, e.duration) as Fraction) < 0,
  );
}

/**
 * Move events in time: every start plus an amount of quarter notes (negative
 * moves them earlier). Durations and the other fields are kept. It returns
 * `[]` if the amount isn't valid.
 *
 * @param events - the events
 * @param amount - how far to move them, in quarter notes
 * @returns the events moved, in their order
 * @example
 * Events.shift([{ value: "C4", start: [0, 1], duration: [1, 1] }], [3, 2])
 * // => [{ value: "C4", start: [3, 2], duration: [1, 1] }]
 */
export function shift<E extends Timed>(events: E[], amount: TimeValue): E[] {
  if (fraction(amount) === null) return [];
  return list(events).map((e) => ({
    ...e,
    start: add(e.start, amount) as Fraction,
  }));
}

/**
 * Cut a range out of events: the events that start in it (as
 * `Events.inRange`), moved so the range starts at 0, and cut where it ends
 * (an event that lasts past the end is shortened). It returns `[]` if a
 * position isn't valid.
 *
 * @param events - the events
 * @param start - the first position of the range, in quarter notes
 * @param end - the position after the range
 * @returns the events of the range, from 0
 * @example
 * const events = [
 *   { value: "C4", start: [0, 1], duration: [4, 1] },
 *   { value: "E4", start: [4, 1], duration: [4, 1] },
 * ];
 * Events.slice(events, 4, 6)
 * // => [{ value: "E4", start: [0, 1], duration: [2, 1] }]
 */
export function slice<E extends Timed>(
  events: E[],
  start: TimeValue,
  end: TimeValue,
): E[] {
  const from = fraction(start);
  const to = fraction(end);
  if (from === null || to === null) return [];
  return inRange(events, from, to).map((e) => {
    const finish = add(e.start, e.duration) as Fraction;
    return {
      ...e,
      start: sub(e.start, from) as Fraction,
      duration:
        compare(finish, to) > 0
          ? (sub(to, e.start) as Fraction)
          : (fraction(e.duration) as Fraction),
    };
  });
}

/**
 * Join several lists of events (voices, tracks, parts) into one, sorted by
 * start. Events that start together keep the order of the lists, then their
 * order in their list.
 *
 * @param lists - the lists of events
 * @returns one list, sorted by start
 * @example
 * const melody = [{ value: "E4", start: [0, 1], duration: [2, 1] }];
 * const bass = [
 *   { value: "C3", start: [0, 1], duration: [1, 1] },
 *   { value: "G2", start: [1, 1], duration: [1, 1] },
 * ];
 * Events.merge(melody, bass).map((e) => e.value) // => ["E4", "C3", "G2"]
 */
export function merge<E extends Timed>(...lists: E[][]): E[] {
  return sort(lists.filter(Array.isArray).flat());
}

/**
 * Join tied segments into one event. A segment with `tie: "start"` (or
 * `"continue"`) is joined to the next event with the same `value` that starts
 * where it ends, if that event has `tie: "continue"` or `"stop"`; the joined
 * event has the first segment's fields, the whole duration and no `tie`. A
 * tie with no partner (the next note is another pitch, or there's a gap) is
 * kept as written, with its `tie`. The result is sorted by start.
 *
 * @param events - events whose tied segments have a `tie` field
 * @returns the events with their tied segments joined
 * @example
 * Events.mergeTies([
 *   { value: "C4", start: [3, 1], duration: [1, 1], tie: "start" },
 *   { value: "C4", start: [4, 1], duration: [2, 1], tie: "stop" },
 *   { value: "D4", start: [6, 1], duration: [2, 1] },
 * ])
 * // => [
 * //   { value: "C4", start: [3, 1], duration: [3, 1] },
 * //   { value: "D4", start: [6, 1], duration: [2, 1] },
 * // ]
 */
export function mergeTies<E extends Timed & { value?: unknown; tie?: string }>(
  events: E[],
): E[] {
  const sorted = sort(events);
  const used = new Set<number>();
  const result: E[] = [];
  const tiesOn = (e: E) => e.tie === "start" || e.tie === "continue";
  const takesTie = (e: E) => e.tie === "continue" || e.tie === "stop";
  for (let i = 0; i < sorted.length; i++) {
    if (used.has(i)) continue;
    const first = sorted[i];
    let last = first;
    let finish = add(first.start, first.duration) as Fraction;
    let joined = false;
    while (tiesOn(last)) {
      let next = -1;
      for (let j = i + 1; j < sorted.length; j++) {
        const order = compare(sorted[j].start, finish);
        if (order > 0) break;
        if (
          order === 0 &&
          !used.has(j) &&
          takesTie(sorted[j]) &&
          sorted[j].value === first.value
        ) {
          next = j;
          break;
        }
      }
      if (next === -1) break;
      used.add(next);
      joined = true;
      last = sorted[next];
      finish = add(last.start, last.duration) as Fraction;
    }
    if (!joined) {
      result.push(first);
      continue;
    }
    const merged = {
      ...first,
      duration: sub(finish, first.start) as Fraction,
    };
    delete merged.tie;
    // a chain that ends on a tie with no partner keeps it open
    if (tiesOn(last)) merged.tie = "start";
    result.push(merged);
  }
  return result;
}

/**
 * Group events by the chord they're played over: one span per chord (from
 * `Chart.chords`, or any list of events), with the events that start while
 * it plays. Each span is the chord with its fields and `events`, each with
 * `at`, where it starts from the chord's start. An event that started under
 * the chord before is in that one's span only. Chords and events are taken
 * in order of start.
 *
 * @param events - the events (notes of a melody, a bass line…)
 * @param chords - the chords, with a `start` and a `duration`
 * @returns one span per chord, in order
 * @example
 * const chords = Chart.chords(Chart.parse("| Dm7 G7 |"));
 * const melody = [
 *   { value: "F4", start: [0, 1], duration: [1, 1] },
 *   { value: "B4", start: [5, 2], duration: [1, 2] },
 * ];
 * Events.byChord(melody, chords).map((s) => [s.value, s.events.map((e) => [e.value, e.at])])
 * // => [["Dm7", [["F4", [0, 1]]]], ["G7", [["B4", [1, 2]]]]]
 */
export function byChord<C extends Timed, E extends Timed>(
  events: E[],
  chords: C[],
): ChordSpan<C, E>[] {
  const notes = sort(events);
  let i = 0;
  return sort(chords).map((chord) => {
    const finish = add(chord.start, chord.duration) as Fraction;
    while (i < notes.length && compare(notes[i].start, chord.start) < 0) i++;
    const inside: (E & { at: Fraction })[] = [];
    while (i < notes.length && compare(notes[i].start, finish) < 0) {
      inside.push({
        ...notes[i],
        at: sub(notes[i].start, chord.start) as Fraction,
      });
      i++;
    }
    return { ...chord, events: inside };
  });
}

/**
 * Play events written over a chart's bars on its played form (repeats,
 * endings, D.C., choruses), as `Chart.unroll` plays the bars. The events are
 * written once, with `start` counted through the written bars one after
 * another (bar 2 of a 4/4 chart starts at 4). Each played bar gets the events
 * that start in its written bar, moved to where it's played, with `bar`, its
 * index in the played form (it replaces a `bar` the events had, as in
 * `Chart.chords`); the other fields are kept. A bar lasts what its meter says,
 * so in a bar written with more notes than its meter holds, the extra notes
 * fall in the next bar. An event that lasts
 * past its bar keeps its duration. With the chart's chords from
 * `Chart.chords` (same options), the melody and the chords are a lead sheet
 * in played time. It returns `[]` if the chart is empty or can't be played.
 *
 * @param events - the events, in written time
 * @param chart - a chart from `Chart.parse`
 * @param options - as in `Chart.unroll`
 * @returns the played events, sorted by start
 * @example
 * const chart = Chart.parse("|: C | G :|");
 * const melody = [
 *   { value: "E4", start: [0, 1], duration: [4, 1] },
 *   { value: "D4", start: [4, 1], duration: [4, 1] },
 * ];
 * Events.unroll(melody, chart).map((e) => [e.value, e.start, e.bar])
 * // => [["E4", [0, 1], 0], ["D4", [4, 1], 1], ["E4", [8, 1], 2], ["D4", [12, 1], 3]]
 */
export function unroll<E extends Timed>(
  events: E[],
  chart: Chart,
  options?: UnrollOptions,
): PlayedEvent<E>[] {
  if (!chart || chart.empty) return [];
  const played: PlayedBar[] = unrollChart(chart, options);
  if (played.length === 0) return [];
  // where each written bar starts, in written time
  const starts: Fraction[] = [];
  let at: Fraction = [0, 1];
  for (const bar of chart.bars) {
    starts.push(at);
    at = add(at, meter(bar.meter).bar) as Fraction;
  }
  const writtenEnd = at;
  // the events of each written bar, with where they start in it
  const inBar: [E, Fraction][][] = chart.bars.map(() => []);
  let b = 0;
  for (const e of sort(events)) {
    if (compare(e.start, 0) < 0 || compare(e.start, writtenEnd) >= 0) continue;
    while (b + 1 < starts.length && compare(e.start, starts[b + 1]) >= 0) b++;
    inBar[b].push([e, sub(e.start, starts[b]) as Fraction]);
  }
  const result: PlayedEvent<E>[] = [];
  for (const bar of played) {
    for (const [e, offset] of inBar[bar.bar]) {
      result.push({
        ...e,
        start: add(bar.start, offset) as Fraction,
        bar: bar.index,
      });
    }
  }
  return result;
}

/** An event that `Events.sustain` made longer keeps its own duration here. */
export type Sustained<E extends Timed> = E & {
  /** How long the key was held: the duration before the pedal */
  keyDuration?: Fraction;
};

/**
 * Hold events with a sustain pedal, as a piano does: an event released while
 * the pedal is down lasts until the pedal is up, or until the same `value`
 * starts again (a key played again strikes its string again), whichever
 * comes first. An event released with the pedal up is unchanged, and none is
 * shortened. The pedal is a list of spans, `{ start, duration }`, when it's
 * down; spans are half-open, so an event released where the pedal goes down
 * is held, and one released where it goes up isn't. The events whose
 * duration changed keep the one they had as `keyDuration`; the other fields
 * are kept. Half-pedalling isn't modelled: the pedal is down or up.
 *
 * Only one pedal applies to the events: for several instruments (MIDI
 * channels), call it for each with its own pedal. Values are compared as
 * they are (`"C#4"` and `"Db4"` are two notes): use MIDI numbers or one
 * spelling.
 *
 * @param events - the notes, with their key durations
 * @param pedals - when the pedal is down: `{ start, duration }` spans
 * @returns the events, in their order, with the pedal in their durations
 * @example
 * const notes = [
 *   { value: 48, start: [0, 1], duration: [1, 2] },
 *   { value: 55, start: [1, 1], duration: [1, 2] },
 *   { value: 48, start: [3, 1], duration: [1, 1] },
 * ];
 * Events.sustain(notes, [{ start: [0, 1], duration: [4, 1] }]);
 * // => [
 * //   { value: 48, start: [0, 1], duration: [3, 1], keyDuration: [1, 2] },
 * //   { value: 55, start: [1, 1], duration: [3, 1], keyDuration: [1, 2] },
 * //   { value: 48, start: [3, 1], duration: [1, 1] },
 * // ]
 */
export function sustain<E extends Timed & { value?: unknown }>(
  events: E[],
  pedals: Timed[],
): Sustained<E>[] {
  const notes = list(events);
  // the pedal: spans sorted and joined where they touch or overlap
  const spans: [Fraction, Fraction][] = [];
  for (const p of sort(Array.isArray(pedals) ? pedals : [])) {
    const from = fraction(p.start) as Fraction;
    const to = add(p.start, p.duration) as Fraction;
    const last = spans[spans.length - 1];
    if (last && compare(from, last[1]) <= 0) {
      if (compare(to, last[1]) > 0) last[1] = to;
    } else if (compare(from, to) < 0) spans.push([from, to]);
  }
  if (!spans.length) return notes.map((e) => ({ ...e }));
  // the span where a position is, if the pedal is down there
  const spanAt = (position: Fraction): [Fraction, Fraction] | undefined => {
    let lo = 0;
    let hi = spans.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (compare(position, spans[mid][0]) < 0) hi = mid - 1;
      else if (compare(position, spans[mid][1]) >= 0) lo = mid + 1;
      else return spans[mid];
    }
    return undefined;
  };
  // the starts of each value, sorted, to find where it's played again
  const startsOf = new Map<unknown, Fraction[]>();
  for (const e of sort(notes)) {
    if (compare(e.duration, 0) === 0) continue;
    const starts = startsOf.get(e.value) ?? [];
    startsOf.set(e.value, starts);
    starts.push(fraction(e.start) as Fraction);
  }
  const nextStart = (e: E): Fraction | undefined => {
    const starts = startsOf.get(e.value) as Fraction[];
    let lo = 0;
    let hi = starts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (compare(starts[mid], e.start) <= 0) lo = mid + 1;
      else hi = mid;
    }
    return starts[lo];
  };
  return notes.map((e) => {
    if (compare(e.duration, 0) === 0) return { ...e };
    const released = add(e.start, e.duration) as Fraction;
    const span = spanAt(released);
    if (!span) return { ...e };
    const again = nextStart(e);
    const until = again && compare(again, span[1]) < 0 ? again : span[1];
    if (compare(until, released) <= 0) return { ...e };
    return {
      ...e,
      duration: sub(until, e.start) as Fraction,
      keyDuration: fraction(e.duration) as Fraction,
    };
  });
}
