import type { BeatMap } from "@tonaljs/beat-map";
import type { Chart, ChartBar } from "@tonaljs/chart";
import type { Fraction } from "@tonaljs/time";

/** A channel event, with its channel from 0 to 15 (drums are channel 9). */
type ChannelEvent = { tick: number; channel: number };

/**
 * An event of a MIDI file track, at its tick from the start of the track.
 * Channel events have their channel (0 to 15); meta events their data; what
 * the reader doesn't decode is kept as bytes, so it can be written back.
 */
export type MidiEvent =
  | (ChannelEvent & { type: "noteOn"; note: number; velocity: number })
  | (ChannelEvent & { type: "noteOff"; note: number; velocity: number })
  | (ChannelEvent & { type: "polyAftertouch"; note: number; pressure: number })
  | (ChannelEvent & {
      type: "controlChange";
      controller: number;
      value: number;
    })
  | (ChannelEvent & { type: "programChange"; program: number })
  | (ChannelEvent & { type: "channelAftertouch"; pressure: number })
  /** From -8192 to 8191, 0 is no bend */
  | (ChannelEvent & { type: "pitchBend"; value: number })
  | { tick: number; type: "setTempo"; microsecondsPerQuarter: number }
  | {
      tick: number;
      type: "timeSignature";
      numerator: number;
      denominator: number;
      /** MIDI clocks per metronome click */
      metronome: number;
      /** Thirty-second notes per 24 MIDI clocks (8 is the usual) */
      thirtyseconds: number;
    }
  | { tick: number; type: "keySignature"; sharps: number; minor: boolean }
  | {
      tick: number;
      type:
        | "text"
        | "copyright"
        | "trackName"
        | "instrumentName"
        | "lyric"
        | "marker"
        | "cuePoint";
      text: string;
    }
  | { tick: number; type: "endOfTrack" }
  /** A meta event of another type, with its bytes */
  | { tick: number; type: "meta"; metaType: number; data: number[] }
  /** A system exclusive message, with its bytes (`escape` for an F7 event) */
  | { tick: number; type: "sysex"; data: number[]; escape?: true };

/**
 * A track: its name (from its first track name event), its events, and the
 * tick where it ends: its end of track event, or its last event when it
 * couldn't be read to the end.
 */
export type MidiTrack = { name: string; events: MidiEvent[]; end: number };

/** A MIDI file as written: its header and its tracks of events, in ticks. */
export type MidiFile = {
  /** 0 (one track), 1 (tracks played together) or 2 (separate sequences) */
  format: number;
  /** Ticks per quarter note; 0 when the file counts time in frames (SMPTE) */
  ppq: number;
  /** When the file counts time in frames instead of quarter notes */
  smpte?: { framesPerSecond: number; ticksPerFrame: number };
  tracks: MidiTrack[];
  /** What the reader couldn't read (a truncated track, bytes it didn't expect) */
  errors: string[];
};

/** A note of a MIDI file: a note-on and its note-off, in ticks. */
export type MidiNote = {
  tick: number;
  ticks: number;
  note: number;
  velocity: number;
  channel: number;
  track: number;
  /** A note-on with no note-off, ended at the end of its track */
  unclosed?: true;
};

/** A note of a MIDI file as a tonal event, in quarter notes. */
export type MidiNoteEvent = {
  /** The MIDI note number */
  value: number;
  start: Fraction;
  duration: Fraction;
  velocity: number;
  channel: number;
  track: number;
  /** A note-on with no note-off, ended at the end of its track */
  unclosed?: true;
};

/** A key signature of a MIDI file, as an event that starts where it's set. */
export type MidiKey = {
  /** The key, like "Eb major" or "C minor" */
  value: string;
  start: Fraction;
  sharps: number;
  minor: boolean;
};

/**
 * How a note-on of a pitch that's already sounding (same track, channel and
 * note) pairs with the note-offs: `"stack"` keeps both notes sounding, and
 * each note-off ends the earliest; `"retrigger"` ends the sounding note at
 * the new note-on.
 */
export type Pairing = "stack" | "retrigger";

export type ReadOptions = {
  /** Default "stack" */
  pairing?: Pairing;
  /** The tick at position 0, for music shifted from the file's start. Default 0. */
  origin?: number;
};

const EMPTY: MidiFile = { format: 0, ppq: 0, tracks: [], errors: [] };

const TEXT_TYPES: Record<number, string> = {
  1: "text",
  2: "copyright",
  3: "trackName",
  4: "instrumentName",
  5: "lyric",
  6: "marker",
  7: "cuePoint",
};

/**
 * Read a MIDI file (a Standard MIDI File, `.mid`): its header and every event
 * of its tracks, in ticks. It never throws: what it can't read goes to
 * `errors`, and the rest is kept (files in the wild are often truncated or
 * damaged). Running status (also after a meta or system exclusive event, which
 * the standard says cancel it but some files don't), note-ons with velocity 0
 * (kept as they are, read as note-offs by `notes`), system exclusive and
 * unknown meta events are read; unknown chunks are skipped.
 *
 * @param data - the bytes of the file
 * @returns the file, with `errors` for what couldn't be read
 * @example
 * const file = MidiFile.read(readFileSync("song.mid"));
 * file.ppq; // => 480
 * file.tracks.map((t) => t.name); // => ["Tempo", "Piano"]
 */
export function read(data: Uint8Array | ArrayBuffer): MidiFile {
  const d =
    data instanceof Uint8Array
      ? data
      : data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : null;
  if (!d) return { ...EMPTY, errors: ["not bytes"] };
  if (d.length < 14 || text(d, 0, 4) !== "MThd")
    return { ...EMPTY, errors: ["not a MIDI file (no MThd header)"] };
  const file: MidiFile = { format: 0, ppq: 0, tracks: [], errors: [] };
  const headerLength = uint32(d, 4);
  file.format = (d[8] << 8) | d[9];
  const trackCount = (d[10] << 8) | d[11];
  const division = (d[12] << 8) | d[13];
  if (division & 0x8000) {
    file.smpte = {
      framesPerSecond: -(((division >> 8) << 24) >> 24),
      ticksPerFrame: division & 0xff,
    };
  } else file.ppq = division;
  let i = 8 + headerLength;
  while (file.tracks.length < trackCount && i + 8 <= d.length) {
    const id = text(d, i, 4);
    const length = uint32(d, i + 4);
    i += 8;
    let end = i + length;
    if (id !== "MTrk") {
      i = end; // another chunk: skipped
      continue;
    }
    if (end > d.length) {
      file.errors.push(`track ${file.tracks.length}: truncated`);
      end = d.length;
    }
    file.tracks.push(readTrack(d, i, end, file.tracks.length, file.errors));
    i = end;
  }
  if (file.tracks.length < trackCount)
    file.errors.push(
      `${trackCount - file.tracks.length} of ${trackCount} tracks missing`,
    );
  return file;
}

function readTrack(
  d: Uint8Array,
  start: number,
  end: number,
  index: number,
  errors: string[],
): MidiTrack {
  const events: MidiEvent[] = [];
  const errorsBefore = errors.length;
  let name = "";
  let i = start;
  let tick = 0;
  // the last channel status: meta and system exclusive events cancel running
  // status, as the standard says, but some files go on with it after them
  let running = 0;
  const vlq = () => {
    let value = 0;
    for (let k = 0; k < 4 && i < end; k++) {
      const b = d[i++];
      value = (value << 7) | (b & 0x7f);
      if (!(b & 0x80)) return value;
    }
    return value;
  };
  const bytes = (n: number) => Array.from(d.subarray(i, Math.min(i + n, end)));
  while (i < end) {
    tick += vlq();
    if (i >= end) break;
    let status: number;
    if (d[i] & 0x80) {
      status = d[i++];
      if (status < 0xf0) running = status;
    } else if (running) status = running;
    else {
      errors.push(`track ${index}: a data byte without a status at ${i}`);
      break;
    }
    if (status === 0xff) {
      const type = d[i++];
      const length = vlq();
      if (i + length > end) {
        errors.push(`track ${index}: a meta event past the end`);
        break;
      }
      const p = i;
      i += length;
      if (type === 0x2f) {
        events.push({ tick, type: "endOfTrack" });
        break;
      } else if (type === 0x51 && length === 3) {
        const us = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
        events.push({ tick, type: "setTempo", microsecondsPerQuarter: us });
      } else if (type === 0x58 && length >= 4) {
        events.push({
          tick,
          type: "timeSignature",
          numerator: d[p],
          denominator: 2 ** d[p + 1],
          metronome: d[p + 2],
          thirtyseconds: d[p + 3],
        });
      } else if (type === 0x59 && length >= 2) {
        const sharps = (d[p] << 24) >> 24;
        events.push({
          tick,
          type: "keySignature",
          sharps,
          minor: d[p + 1] === 1,
        });
      } else if (TEXT_TYPES[type]) {
        const value = text(d, p, length);
        events.push({ tick, type: TEXT_TYPES[type], text: value } as MidiEvent);
        if (type === 3 && !name) name = value;
      } else {
        const data = Array.from(d.subarray(p, p + length));
        events.push({ tick, type: "meta", metaType: type, data });
      }
    } else if (status === 0xf0 || status === 0xf7) {
      const escape = status === 0xf7;
      const length = vlq();
      const data = bytes(length);
      i += length;
      events.push(
        escape
          ? { tick, type: "sysex", data, escape: true }
          : { tick, type: "sysex", data },
      );
    } else {
      const kind = status & 0xf0;
      const channel = status & 0x0f;
      const size = kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      if (i + size > end) {
        errors.push(`track ${index}: an event past the end`);
        break;
      }
      const a = d[i] & 0x7f;
      const b = size === 2 ? d[i + 1] & 0x7f : 0;
      i += size;
      if (kind === 0x90)
        events.push({ tick, type: "noteOn", channel, note: a, velocity: b });
      else if (kind === 0x80)
        events.push({ tick, type: "noteOff", channel, note: a, velocity: b });
      else if (kind === 0xa0)
        events.push({
          tick,
          type: "polyAftertouch",
          channel,
          note: a,
          pressure: b,
        });
      else if (kind === 0xb0)
        events.push({
          tick,
          type: "controlChange",
          channel,
          controller: a,
          value: b,
        });
      else if (kind === 0xc0)
        events.push({ tick, type: "programChange", channel, program: a });
      else if (kind === 0xd0)
        events.push({ tick, type: "channelAftertouch", channel, pressure: a });
      else
        events.push({
          tick,
          type: "pitchBend",
          channel,
          value: ((b << 7) | a) - 8192,
        });
    }
  }
  // a track that couldn't be read to its end ends at its last event: the time
  // before the bytes it couldn't read (a delta read from damaged bytes can be
  // anything) isn't counted
  const damaged = errors.length > errorsBefore;
  const last = events.length ? events[events.length - 1].tick : 0;
  return { name, events, end: damaged ? last : tick };
}

/**
 * The notes of a MIDI file: each note-on with its note-off (a note-on with
 * velocity 0 is a note-off), in ticks, sorted by tick and note. A note-on
 * with no note-off ends at the end of its track, marked `unclosed`. A
 * note-off with no note sounding is left out. How a note-on of a pitch that's
 * already sounding pairs is the `pairing` option (see `Pairing`).
 *
 * @param file - the file, from `read`
 * @param options - `pairing`, "stack" (default) or "retrigger"
 * @returns the notes, in ticks
 * @example
 * MidiFile.notes(file)[0];
 * // => { tick: 0, ticks: 480, note: 60, velocity: 90, channel: 0, track: 1 }
 */
export function notes(
  file: MidiFile,
  options: { pairing?: Pairing } = {},
): MidiNote[] {
  if (!isFile(file)) return [];
  const retrigger = options.pairing === "retrigger";
  const result: MidiNote[] = [];
  file.tracks.forEach((track, t) => {
    // the note-ons sounding, by channel and note, earliest first
    const sounding = new Map<number, { tick: number; velocity: number }[]>();
    const retriggeredAt = new Map<number, number>();
    const last = Number.isFinite(track.end) ? track.end : 0;
    const close = (key: number, tick: number, unclosed = false) => {
      const on = sounding.get(key)?.shift();
      if (!on) return;
      const note: MidiNote = {
        tick: on.tick,
        ticks: tick - on.tick,
        note: key & 127,
        velocity: on.velocity,
        channel: key >> 7,
        track: t,
      };
      if (unclosed) note.unclosed = true;
      result.push(note);
    };
    for (const e of track.events) {
      if (e.type !== "noteOn" && e.type !== "noteOff") continue;
      const key = (e.channel << 7) | e.note;
      const queue = sounding.get(key) ?? [];
      sounding.set(key, queue);
      if (e.type === "noteOn" && e.velocity > 0) {
        if (retrigger && queue.length && queue[0].tick < e.tick) {
          while (queue.length && queue[0].tick < e.tick) close(key, e.tick);
          retriggeredAt.set(key, e.tick);
        }
        queue.push({ tick: e.tick, velocity: e.velocity });
      } else if (queue.length && queue[0].tick < e.tick) close(key, e.tick);
      // a note-off at the tick of its note-on: a note of length 0, unless a
      // retrigger at this tick already ended the note it was for
      else if (queue.length && retriggeredAt.get(key) !== e.tick)
        close(key, e.tick);
    }
    for (const [key, queue] of sounding)
      while (queue.length) close(key, Math.max(last, queue[0].tick), true);
  });
  return result.sort(
    (a, b) => a.tick - b.tick || a.note - b.note || a.track - b.track,
  );
}

/**
 * The notes of a MIDI file as tonal events, `{ value, start, duration,
 * velocity, channel, track }`, with the MIDI note number as `value` and
 * positions in quarter notes from the `origin` tick, sorted by start. Drums
 * are the notes of channel 9. To group them by voice, use `Map.groupBy` on
 * `track` and `channel`; for note names, `Note.fromMidi` (or spell them in
 * their key). It returns `[]` for a file that counts time in frames.
 *
 * @param file - the file, from `read`
 * @param options - `pairing` (see `notes`) and `origin`, the tick at position 0
 * @returns the events
 * @example
 * MidiFile.events(file)[0];
 * // => { value: 60, start: [0, 1], duration: [1, 1], velocity: 90, channel: 0, track: 1 }
 */
export function events(
  file: MidiFile,
  options: ReadOptions = {},
): MidiNoteEvent[] {
  if (!isFile(file) || !file.ppq) return [];
  const origin = originOf(options);
  if (origin === null) return [];
  return notes(file, options).map((n) => {
    const e: MidiNoteEvent = {
      value: n.note,
      start: ratio(n.tick - origin, file.ppq),
      duration: ratio(n.ticks, file.ppq),
      velocity: n.velocity,
      channel: n.channel,
      track: n.track,
    };
    if (n.unclosed) e.unclosed = true;
    return e;
  });
}

/**
 * The beat map of a MIDI file, from its tempo events: an entry at each tempo
 * change and one a quarter note after the last, with times in seconds from
 * the start of the file. Before the first tempo event the tempo is 120
 * quarter notes a minute, as MIDI says; of two tempo events at one tick, the
 * last one counts. With `origin`, positions count from that tick, and the
 * times stay the file's. It returns `[]` for a file that counts time in
 * frames.
 *
 * @param file - the file, from `read`
 * @param options - `origin`, the tick at position 0
 * @returns the beat map, for `BeatMap.toSeconds` and `BeatMap.toPosition`
 * @example
 * // 120 a minute, then 60 from the second bar
 * MidiFile.beatMap(file);
 * // => [
 * //   { position: [0, 1], time: 0 },
 * //   { position: [4, 1], time: 2 },
 * //   { position: [5, 1], time: 3 },
 * // ]
 */
export function beatMap(file: MidiFile, options: ReadOptions = {}): BeatMap {
  if (!isFile(file) || !file.ppq) return [];
  const origin = originOf(options);
  if (origin === null) return [];
  // microseconds per quarter from each tick on: 120 a minute at 0
  const tempos = new Map<number, number>([[0, 500000]]);
  for (const e of sorted(file, "setTempo"))
    if (e.microsecondsPerQuarter > 0)
      tempos.set(e.tick, e.microsecondsPerQuarter);
  const ticks = [...tempos.keys()].sort((a, b) => a - b);
  const map: BeatMap = [];
  let time = 0;
  for (let k = 0; k < ticks.length; k++) {
    const tick = ticks[k];
    map.push({ position: ratio(tick - origin, file.ppq), time });
    const next = k + 1 < ticks.length ? ticks[k + 1] : tick + file.ppq;
    time += ((next - tick) * (tempos.get(tick) as number)) / file.ppq / 1e6;
  }
  const last = ticks[ticks.length - 1] + file.ppq;
  map.push({ position: ratio(last - origin, file.ppq), time });
  return map;
}

/**
 * The bars of a MIDI file as a chart without chords, from its time signature
 * events: 4/4 before the first one (as MIDI says), and bars until the end of
 * the bar where the last note ends. A time signature
 * that changes in the middle of a bar makes that bar shorter (a 2/4 bar
 * before a 3/4 that comes two beats into a 4/4 bar). A time signature that
 * would leave a bar no time signature can write (a few ticks off a bar line)
 * moves to the nearest bar line, and the chart's `problems` say how far:
 * the notes keep their positions, but near it the bar lines (`Chart.barAt`,
 * and the metric weight of a place in its bar) are off by that much. The bars
 * end with the last note (with no notes, with the last track), and there are
 * at most 100,000 (as many as `Chart.unroll` plays). With `origin`, the bars
 * start at that tick. Chords come from elsewhere: a lead
 * sheet, or an analysis of the notes. It returns an empty chart for a file
 * that counts time in frames.
 *
 * @param file - the file, from `read`
 * @param options - `origin`, the tick where the first bar starts
 * @returns the chart
 * @example
 * MidiFile.chart(file).bars.map((b) => b.meter); // => ["4/4", "4/4", "3/4"]
 */
export function chart(file: MidiFile, options: ReadOptions = {}): Chart {
  const empty: Chart = { empty: true, bars: [], problems: [] };
  if (!isFile(file) || !file.ppq) return empty;
  const origin = originOf(options);
  if (origin === null) return empty;
  const ppq = file.ppq;
  const problems: string[] = [];
  // the meter in effect from each tick, from the origin on
  const meters = new Map<number, [number, number]>([[origin, [4, 4]]]);
  for (const e of sorted(file, "timeSignature")) {
    if (e.numerator < 1 || e.denominator < 1) continue;
    meters.set(Math.max(e.tick, origin), [e.numerator, e.denominator]);
  }
  const changes = [...meters.keys()].sort((a, b) => a - b);
  // the end: the last note's (and past the start of every note: a note of
  // length 0 at the end still starts in a bar); the end of the tracks only
  // without notes (a track without notes can end anywhere)
  const all = notes(file);
  const end = all.length
    ? all.reduce(
        (m, n) => Math.max(m, n.tick + n.ticks, n.tick + 1),
        origin + 1,
      )
    : file.tracks.reduce(
        (m, t) => Math.max(m, Number.isFinite(t.end) ? t.end : 0),
        origin + 1,
      );
  // a short bar in the lower note of its meter if it fits, else in 8ths, 16ths…
  const written = (length: number, den: number): string | null => {
    let lower = den;
    while ((length * lower) % (4 * ppq) !== 0 && lower < 128) lower *= 2;
    return (length * lower) % (4 * ppq) === 0
      ? `${(length * lower) / (4 * ppq)}/${lower}`
      : null;
  };
  // a time signature that would leave a bar no time signature can write (a
  // few ticks off a bar line) moves to the nearest bar line of the meter
  // before it (not past the next time signature)
  const segments: { tick: number; meter: [number, number] }[] = [];
  changes.forEach((tick, k) => {
    const meter = meters.get(tick) as [number, number];
    const prev = segments[segments.length - 1];
    let at = tick;
    if (prev) {
      const barTicks = (4 * ppq * prev.meter[0]) / prev.meter[1];
      const rest = (tick - prev.tick) % barTicks;
      if (rest && !written(rest, prev.meter[1])) {
        const down = tick - rest;
        const up = down + barTicks;
        const next = k + 1 < changes.length ? changes[k + 1] : Infinity;
        at = tick - down <= up - tick || up >= next ? down : up;
        problems.push(
          `the ${meter[0]}/${meter[1]} at tick ${tick} isn't on a bar line: moved to tick ${at}, ${quarters(Math.abs(at - tick), ppq)} ${at < tick ? "earlier" : "later"}`,
        );
      }
      if (at <= prev.tick) segments.pop();
    }
    segments.push({ tick: at, meter });
  });
  const bars: ChartBar[] = [];
  // as many bars as Chart.unroll plays: a damaged file can say it lasts days
  const tooMany = () => {
    if (bars.length < MAX_BARS) return false;
    problems.push(
      `more than ${MAX_BARS} bars: the chart stops there (the file goes on to tick ${end})`,
    );
    return true;
  };
  for (let k = 0; k < segments.length; k++) {
    const [num, den] = segments[k].meter;
    const from = segments[k].tick;
    const barTicks = (4 * ppq * num) / den;
    const until =
      k + 1 < segments.length
        ? segments[k + 1].tick
        : from + Math.max(1, Math.ceil((end - from) / barTicks)) * barTicks;
    for (let at = from; at < until; at += barTicks) {
      if (tooMany()) return { empty: false, bars, problems };
      const length = Math.min(barTicks, until - at);
      const meter =
        length === barTicks ? `${num}/${den}` : written(length, den);
      if (meter) bars.push({ meter, chords: [] });
      else
        problems.push(
          `bar ${bars.length + 1}: ${length} ticks, no time signature writes it`,
        );
    }
  }
  return { empty: bars.length === 0, bars, problems };
}

const MAX_BARS = 100000;

const MAJOR = [
  "Cb",
  "Gb",
  "Db",
  "Ab",
  "Eb",
  "Bb",
  "F",
  "C",
  "G",
  "D",
  "A",
  "E",
  "B",
  "F#",
  "C#",
];
const MINOR = [
  "Ab",
  "Eb",
  "Bb",
  "F",
  "C",
  "G",
  "D",
  "A",
  "E",
  "B",
  "F#",
  "C#",
  "G#",
  "D#",
  "A#",
];

/**
 * The key signatures of a MIDI file, as events from the tick they're set:
 * `{ value, start, sharps, minor }`, with the key as `value` ("Eb major",
 * "C minor"). A key signature says what the file was written in, which is
 * often wrong (a default C major) or missing: check it against the notes.
 * Signatures out of the range of -7 to 7 are left out. It returns `[]` for a
 * file that counts time in frames.
 *
 * @param file - the file, from `read`
 * @param options - `origin`, the tick at position 0
 * @returns the keys, sorted by start
 * @example
 * MidiFile.keys(file);
 * // => [{ value: "Eb major", start: [0, 1], sharps: -3, minor: false }]
 */
export function keys(file: MidiFile, options: ReadOptions = {}): MidiKey[] {
  if (!isFile(file) || !file.ppq) return [];
  const origin = originOf(options);
  if (origin === null) return [];
  return sorted(file, "keySignature")
    .filter((e) => Number.isInteger(e.sharps) && Math.abs(e.sharps) <= 7)
    .map((e) => ({
      value: `${(e.minor ? MINOR : MAJOR)[e.sharps + 7]} ${e.minor ? "minor" : "major"}`,
      start: ratio(e.tick - origin, file.ppq),
      sharps: e.sharps,
      minor: e.minor,
    }));
}

/** The events of a type in every track, sorted by tick (stable: track order). */
function sorted<T extends MidiEvent["type"]>(
  file: MidiFile,
  type: T,
): Extract<MidiEvent, { type: T }>[] {
  const found = file.tracks.flatMap((t) =>
    t.events.filter(
      (e): e is Extract<MidiEvent, { type: T }> => e.type === type,
    ),
  );
  return found.sort((a, b) => a.tick - b.tick);
}

function isFile(file: MidiFile): boolean {
  return (
    !!file &&
    typeof file === "object" &&
    Array.isArray(file.tracks) &&
    file.tracks.every((t) => t && Array.isArray(t.events))
  );
}

function originOf(options: ReadOptions): number | null {
  const origin = options?.origin ?? 0;
  return Number.isSafeInteger(origin) ? origin : null;
}

/** A number of ticks as quarter notes, in words: "1/96 of a quarter note", "2 quarter notes". */
function quarters(ticks: number, ppq: number): string {
  const [n, d] = ratio(ticks, ppq);
  if (d === 1) return `${n} quarter note${n === 1 ? "" : "s"}`;
  return n < d ? `${n}/${d} of a quarter note` : `${n}/${d} quarter notes`;
}

function ratio(n: number, d: number): Fraction {
  const g = gcd(n, d) || 1;
  return [n / g + 0, d / g];
}

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  while (b) [a, b] = [b, a % b];
  return a;
}

function uint32(d: Uint8Array, i: number): number {
  return ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
}

function text(d: Uint8Array, i: number, n: number): string {
  let s = "";
  for (let k = i; k < i + n && k < d.length; k++)
    s += String.fromCharCode(d[k]);
  return s;
}
