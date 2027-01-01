import { type BeatMap, tempos } from "@tonaljs/beat-map";
import { type Chart, type ChartBar, unroll } from "@tonaljs/chart";
import { toMidi } from "@tonaljs/midi";
import { type Fraction, type TimeValue, fraction } from "@tonaljs/time";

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
  /** The program (instrument, 0 to 127) of its channel at its note-on, in its track */
  program: number;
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
  /** The program (instrument, 0 to 127) of its channel at its note-on, in its track */
  program: number;
  /** A note-on with no note-off, ended at the end of its track */
  unclosed?: true;
  /** With `sustain`, for a note the pedal held longer: how long its key was down */
  keyDuration?: Fraction;
};

/**
 * When the sustain pedal (controller 64) of a channel is down, as a span in
 * quarter notes.
 */
export type MidiPedal = {
  start: Fraction;
  duration: Fraction;
  channel: number;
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

/** The options of `events`. */
export type EventsOptions = ReadOptions & {
  /** Hold the notes with the sustain pedal of their channel. Default false. */
  sustain?: boolean;
};

/** The options of `pedals`. */
export type PedalOptions = {
  /** The tick at position 0. Default 0. */
  origin?: number;
  /** The lowest controller value that puts the pedal down. Default 64. */
  threshold?: number;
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
 * already sounding pairs is the `pairing` option (see `Pairing`). A note's
 * `program` is the instrument of its channel when it starts: the last
 * program change of that channel in its track (0 before any).
 *
 * @param file - the file, from `read`
 * @param options - `pairing`, "stack" (default) or "retrigger"
 * @returns the notes, in ticks
 * @example
 * MidiFile.notes(file)[0];
 * // => { tick: 0, ticks: 480, note: 60, velocity: 90, channel: 0, track: 1, program: 0 }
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
    const sounding = new Map<
      number,
      { tick: number; velocity: number; program: number }[]
    >();
    // the program of each channel: its last program change in this track
    const program = new Array<number>(16).fill(0);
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
        program: on.program,
      };
      if (unclosed) note.unclosed = true;
      result.push(note);
    };
    for (const e of track.events) {
      if (e.type === "programChange") program[e.channel] = e.program;
      if (e.type !== "noteOn" && e.type !== "noteOff") continue;
      const key = (e.channel << 7) | e.note;
      const queue = sounding.get(key) ?? [];
      sounding.set(key, queue);
      if (e.type === "noteOn" && e.velocity > 0) {
        if (retrigger && queue.length && queue[0].tick < e.tick) {
          while (queue.length && queue[0].tick < e.tick) close(key, e.tick);
          retriggeredAt.set(key, e.tick);
        }
        queue.push({
          tick: e.tick,
          velocity: e.velocity,
          program: program[e.channel],
        });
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
 * velocity, channel, track, program }`, with the MIDI note number as `value`
 * and positions in quarter notes from the `origin` tick, sorted by start.
 * Drums are the notes of channel 9. `program` is the instrument of the
 * note's channel when it starts (see `notes`). To group them by voice, use `Map.groupBy` on
 * `track` and `channel`; for note names, `Note.fromMidi` (or spell them in
 * their key). It returns `[]` for a file that counts time in frames.
 *
 * A note's duration is how long its key was down. With `sustain`, the
 * sustain pedal of its channel holds it, as `Events.sustain` does with the
 * spans of `pedals`: a note released while the pedal is down lasts until the
 * pedal is up or its key is played again, and keeps its key's duration as
 * `keyDuration`. Performances (a recorded keyboard, a transcription) need it
 * for what sounds; written music rarely has a pedal.
 *
 * @param file - the file, from `read`
 * @param options - `pairing` (see `notes`), `origin` (the tick at position
 * 0) and `sustain`
 * @returns the events
 * @example
 * MidiFile.events(file)[0];
 * // => { value: 60, start: [0, 1], duration: [1, 1], velocity: 90, channel: 0, track: 1, program: 0 }
 */
export function events(
  file: MidiFile,
  options: EventsOptions = {},
): MidiNoteEvent[] {
  if (!isFile(file) || !file.ppq) return [];
  const origin = originOf(options);
  if (origin === null) return [];
  const list = notes(file, options);
  const until = options?.sustain ? sustained(file, list) : null;
  return list.map((n, i) => {
    const e: MidiNoteEvent = {
      value: n.note,
      start: ratio(n.tick - origin, file.ppq),
      duration: ratio(n.ticks, file.ppq),
      velocity: n.velocity,
      channel: n.channel,
      track: n.track,
      program: n.program,
    };
    if (n.unclosed) e.unclosed = true;
    if (until && until[i] > n.tick + n.ticks) {
      e.keyDuration = e.duration;
      e.duration = ratio(until[i] - n.tick, file.ppq);
    }
    return e;
  });
}

/**
 * Where each note ends with the pedal of its channel, in ticks: the rule of
 * `Events.sustain` (a note released while the pedal is down lasts until the
 * pedal is up, or until the same note starts again on its channel, and is
 * never shortened), in integers, which is faster and keeps `read` and
 * `events` small. The tests check both give the same notes.
 */
function sustained(file: MidiFile, list: MidiNote[]): number[] {
  // the pedal of each channel, spans that touch or overlap joined
  const spans = new Map<number, [number, number][]>();
  for (const p of pedalTicks(file, 64)) {
    const s = spans.get(p.channel) ?? [];
    spans.set(p.channel, s);
    const last = s[s.length - 1];
    if (last && p.from <= last[1]) last[1] = Math.max(last[1], p.to);
    else s.push([p.from, p.to]);
  }
  // the starts of each note of each channel, sorted
  const starts = new Map<number, number[]>();
  for (const n of list) {
    if (n.ticks === 0) continue;
    const key = n.channel * 128 + n.note;
    const s = starts.get(key) ?? [];
    starts.set(key, s);
    s.push(n.tick);
  }
  for (const s of starts.values()) s.sort((a, b) => a - b);
  return list.map((n) => {
    if (n.ticks === 0) return n.tick;
    const released = n.tick + n.ticks;
    const s = spans.get(n.channel);
    if (!s) return released;
    let lo = 0;
    let hi = s.length - 1;
    let span: [number, number] | undefined;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (released < s[mid][0]) hi = mid - 1;
      else if (released >= s[mid][1]) lo = mid + 1;
      else {
        span = s[mid];
        break;
      }
    }
    if (!span) return released;
    // the first start of the same note after this one
    const t = starts.get(n.channel * 128 + n.note) as number[];
    lo = 0;
    hi = t.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (t[mid] <= n.tick) lo = mid + 1;
      else hi = mid;
    }
    const until = lo < t.length && t[lo] < span[1] ? t[lo] : span[1];
    return Math.max(until, released);
  });
}

/**
 * When the sustain pedal is down, from the controller 64 events of each
 * channel (in any track): spans `{ start, duration, channel }` in quarter
 * notes from the `origin` tick, sorted by start. The pedal is down from a
 * value of `threshold` (64, as MIDI says) and up below it; half-pedalling
 * isn't modelled. A pedal never released lasts until the end of the file
 * (its last track). With the notes, `Events.sustain` holds them; `events`
 * does it with `{ sustain: true }`. It returns `[]` for a file that counts
 * time in frames.
 *
 * @param file - the file, from `read`
 * @param options - `origin`, the tick at position 0, and `threshold`
 * @returns the pedal spans
 * @example
 * MidiFile.pedals(file);
 * // => [{ start: [0, 1], duration: [4, 1], channel: 0 }]
 */
export function pedals(
  file: MidiFile,
  options: PedalOptions = {},
): MidiPedal[] {
  if (!isFile(file) || !file.ppq) return [];
  const origin = originOf(options);
  if (origin === null) return [];
  const threshold = options?.threshold ?? 64;
  if (typeof threshold !== "number" || !Number.isFinite(threshold)) return [];
  return pedalTicks(file, threshold).map((p) => ({
    start: ratio(p.from - origin, file.ppq),
    duration: ratio(p.to - p.from, file.ppq),
    channel: p.channel,
  }));
}

/** The pedal spans in ticks, sorted by start, then channel. */
function pedalTicks(
  file: MidiFile,
  threshold: number,
): { from: number; to: number; channel: number }[] {
  const end = file.tracks.reduce(
    (m, t) => Math.max(m, Number.isFinite(t.end) ? t.end : 0),
    0,
  );
  const result: { from: number; to: number; channel: number }[] = [];
  const downAt = new Map<number, number>();
  const span = (channel: number, from: number, to: number) => {
    if (to > from) result.push({ from, to, channel });
  };
  // the controller 64 events, sorted only when two tracks have them
  let pedal: Extract<MidiEvent, { type: "controlChange" }>[] = [];
  let tracks = 0;
  for (const t of file.tracks) {
    const found = t.events.filter(
      (e): e is Extract<MidiEvent, { type: "controlChange" }> =>
        e.type === "controlChange" && e.controller === 64,
    );
    if (!found.length) continue;
    pedal = tracks++ ? pedal.concat(found) : found;
  }
  if (tracks > 1) pedal.sort((a, b) => a.tick - b.tick);
  for (const e of pedal) {
    const down = downAt.get(e.channel);
    if (e.value >= threshold) {
      if (down === undefined) downAt.set(e.channel, e.tick);
    } else if (down !== undefined) {
      span(e.channel, down, e.tick);
      downAt.delete(e.channel);
    }
  }
  for (const [channel, down] of downAt)
    span(channel, down, Math.max(end, down));
  return result.sort((a, b) => a.from - b.from || a.channel - b.channel);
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
/** A note to write: a tonal event with a MIDI number or a note name as value. */
export type WriteNote = {
  /** A MIDI note number (0 to 127) or a note name with octave ("C4") */
  value: number | string;
  /** In quarter notes from the start */
  start: TimeValue;
  /** In quarter notes */
  duration: TimeValue;
  /** From 1 to 127. Default 100. */
  velocity?: number;
  /** From 0 to 15 (drums are 9). Default 0. */
  channel?: number;
  /** The index of the file's track it's written to. Default 0. */
  track?: number;
  /**
   * The program (instrument, 0 to 127) of its channel: a program change is
   * written before the note when its track and channel have another one (0
   * before any). Default: the one its channel has.
   */
  program?: number;
};

/** A key signature to write: its key ("Eb major", "C minor") from `start`. */
export type WriteKey = { value: string; start: TimeValue };

/** The options of `fromEvents`. */
export type FromEventsOptions = {
  /** Ticks per quarter note, from 1 to 32767. Default 480. */
  ppq?: number;
  /** The tempo: a tempo event where each tempo of the map starts */
  beatMap?: BeatMap;
  /** The bars: a time signature where the meter of its played bars changes */
  chart?: Chart;
  /** The key signatures */
  keys?: WriteKey[];
  /**
   * 0 writes one track; 1, a track per `track` value. Default 0 when every
   * event is on track 0, 1 otherwise.
   */
  format?: 0 | 1;
};

/**
 * Write a MIDI file (a Standard MIDI File, `.mid`) to bytes: the shape `read`
 * returns, or `fromEvents` makes, so `read(write(file))` gives the same
 * tracks and events back. Each track is written with its events sorted by
 * tick (keeping their order at the same tick), a track name event first
 * when the track has a `name` and no track name event, and one end of track
 * event at its `end` or its last event, whichever is later. Running status
 * isn't used, so the bytes can differ from the file read, but not the
 * events. A value out of the range MIDI writes is clamped to it (a note to 0
 * to 127, a tick to an integer from 0); a time between two events longer
 * than a delta can say (268,435,455 ticks: 77 hours at 480 a quarter note
 * and 120 a minute, found only in damaged files) is split with empty text
 * events. Text is written a byte per character, as `read` reads it, or in
 * UTF-8 if it has a character past 255. It never throws: it returns empty bytes for something that isn't a file
 * (no tracks array, or neither a `ppq` from 1 to 32767 nor `smpte`).
 *
 * @param file - the file: `{ format, ppq, smpte?, tracks }`
 * @returns the bytes of the file
 * @example
 * const bytes = MidiFile.write(MidiFile.fromEvents(notes, { beatMap }));
 * writeFileSync("song.mid", bytes);
 * MidiFile.events(MidiFile.read(bytes)); // => the notes back
 */
export function write(file: MidiFile): Uint8Array {
  if (!isFile(file)) return new Uint8Array(0);
  const division = divisionOf(file);
  if (division === null) return new Uint8Array(0);
  const tracks = file.tracks.slice(0, 0xffff);
  const format =
    Number.isInteger(file.format) && file.format >= 0 && file.format <= 0xffff
      ? file.format
      : tracks.length > 1
        ? 1
        : 0;
  const out = new Bytes();
  out.text("MThd");
  out.u32(6);
  out.u16(format);
  out.u16(tracks.length);
  out.u16(division);
  for (const track of tracks) writeTrack(out, track);
  return out.bytes();
}

function divisionOf(file: MidiFile): number | null {
  const { ppq, smpte } = file;
  if (Number.isInteger(ppq) && ppq >= 1 && ppq <= 0x7fff) return ppq;
  if (!ppq && smpte) {
    const { framesPerSecond: fps, ticksPerFrame: tpf } = smpte;
    if (
      Number.isInteger(fps) &&
      fps >= 1 &&
      fps <= 128 &&
      Number.isInteger(tpf) &&
      tpf >= 0 &&
      tpf <= 255
    )
      return ((-fps & 0xff) << 8) | tpf;
  }
  return null;
}

function writeTrack(out: Bytes, track: MidiTrack): void {
  out.text("MTrk");
  const at = out.length;
  out.u32(0); // the length, written at the end
  const tickOf = (e: MidiEvent) =>
    Number.isFinite(e.tick) ? Math.max(0, Math.round(e.tick)) : -1;
  const list = track.events.filter(
    (e) => e && e.type !== "endOfTrack" && tickOf(e) >= 0,
  );
  const ticks = list.map(tickOf);
  let order = list.map((_, i) => i);
  if (ticks.some((t, i) => i > 0 && t < ticks[i - 1]))
    order = order.sort((a, b) => ticks[a] - ticks[b] || a - b);
  let last = 0;
  if (
    typeof track.name === "string" &&
    track.name &&
    !list.some((e) => e.type === "trackName")
  ) {
    out.vlq(0);
    out.meta(0x03, encodeText(track.name));
  }
  for (const i of order) {
    const tick = ticks[i];
    out.delta(tick - last);
    last = tick;
    writeEvent(out, list[i]);
  }
  const lastEvent = Math.max(
    last,
    ...track.events
      .filter((e) => e && e.type === "endOfTrack")
      .map((e) => (Number.isFinite(e.tick) ? Math.round(e.tick) : 0)),
  );
  const end = Number.isFinite(track.end)
    ? Math.max(lastEvent, Math.round(track.end))
    : lastEvent;
  out.delta(end - last);
  out.meta(0x2f, []);
  out.setU32(at, out.length - at - 4);
}

const TEXT_CODES: Record<string, number> = {
  text: 1,
  copyright: 2,
  trackName: 3,
  instrumentName: 4,
  lyric: 5,
  marker: 6,
  cuePoint: 7,
};

const CHANNEL_KINDS: Record<string, number> = {
  noteOff: 0x80,
  noteOn: 0x90,
  polyAftertouch: 0xa0,
  controlChange: 0xb0,
  programChange: 0xc0,
  channelAftertouch: 0xd0,
  pitchBend: 0xe0,
};

function writeEvent(out: Bytes, e: MidiEvent): void {
  const kind = CHANNEL_KINDS[e.type];
  if (kind !== undefined) {
    const c = e as Extract<MidiEvent, { channel: number }>;
    out.byte(kind | clamp(c.channel, 0, 15));
    switch (c.type) {
      case "noteOn":
      case "noteOff":
        out.byte(clamp(c.note, 0, 127));
        out.byte(clamp(c.velocity, 0, 127));
        break;
      case "polyAftertouch":
        out.byte(clamp(c.note, 0, 127));
        out.byte(clamp(c.pressure, 0, 127));
        break;
      case "controlChange":
        out.byte(clamp(c.controller, 0, 127));
        out.byte(clamp(c.value, 0, 127));
        break;
      case "programChange":
        out.byte(clamp(c.program, 0, 127));
        break;
      case "channelAftertouch":
        out.byte(clamp(c.pressure, 0, 127));
        break;
      case "pitchBend": {
        const v = clamp(c.value + 8192, 0, 16383);
        out.byte(v & 0x7f);
        out.byte(v >> 7);
      }
    }
    return;
  }
  switch (e.type) {
    case "setTempo": {
      const us = clamp(e.microsecondsPerQuarter, 0, 0xffffff);
      return out.meta(0x51, [(us >> 16) & 255, (us >> 8) & 255, us & 255]);
    }
    case "timeSignature":
      return out.meta(0x58, [
        clamp(e.numerator, 0, 255),
        clamp(Math.log2(e.denominator), 0, 255),
        clamp(e.metronome ?? 24, 0, 255),
        clamp(e.thirtyseconds ?? 8, 0, 255),
      ]);
    case "keySignature":
      return out.meta(0x59, [
        clamp(e.sharps, -128, 127) & 255,
        e.minor ? 1 : 0,
      ]);
    case "meta":
      return out.meta(clamp(e.metaType, 0, 255), bytesOf(e.data));
    case "sysex": {
      const data = bytesOf(e.data);
      out.byte(e.escape ? 0xf7 : 0xf0);
      out.vlq(data.length);
      for (const b of data) out.byte(b);
      return;
    }
    default: {
      const code = TEXT_CODES[e.type];
      if (code && "text" in e) out.meta(code, encodeText(e.text));
    }
  }
}

/**
 * A MIDI file from tonal events: the shape `read` returns, ready for
 * `write`. Each event is a note, `{ value, start, duration, velocity?,
 * channel?, track?, program? }`, with a MIDI number or a note name with octave as
 * `value` and positions in quarter notes from the start (as `events` gives
 * them back). With the options, it also writes the tempo (`beatMap`), the
 * time signatures of a chart's played bars (`chart`) and key signatures
 * (`keys`), on track 0.
 *
 * - Ticks: a position becomes `ppq` (default 480) ticks a quarter note. One
 *   off that grid (a sixteenth triplet is on the grid of 480, a seventh of a
 *   quarter isn't, and a position from seconds rarely is) moves to the
 *   nearest tick: the start and the end of a note are rounded, so notes
 *   that touch still touch, and a note that isn't of length 0 lasts at
 *   least a tick.
 * - Tracks: an event's `track` is the index of the track it's written to,
 *   so the notes of a file read go back to their tracks. Format 0 (one
 *   track) when every event is on track 0, 1 otherwise; `format` forces it.
 *   Every track ends with the last note, or the chart's last bar if later.
 * - Notes of one pitch, channel and track that overlap are written as they
 *   are: MIDI can't say which note-off ends which note, and `events` pairs
 *   each with the earliest note sounding, so notes that end in the order
 *   they start come back the same.
 * - The tempo: the file plays position 0 at 0 seconds, so a beat map that
 *   plays it later is shifted; the first tempo holds from position 0; a tempo
 *   is written in microseconds a quarter note, rounded.
 * - Velocity from 1 to 127, default 100; channel default 0 (drums are 9).
 * - Instruments: a note's `program` writes a program change before it when
 *   its track and channel have another program (0 before any), so the
 *   events of a file read keep their instruments. A channel plays one
 *   program at a time: notes of one channel and track that start together
 *   with different programs all play the last one. Without `program`, a
 *   note plays its channel's.
 * - It never throws. What it leaves out (a value that isn't a note, an
 *   invalid start or duration, a channel that isn't 0 to 15, a program that
 *   isn't 0 to 127, a meter or a key MIDI can't write) and what it moves to
 *   a tick is said in `errors`.
 *
 * To name the tracks, change the file before writing it:
 * `file.tracks[1].name = "Bass"`.
 *
 * @param events - the notes
 * @param options - `ppq`, `beatMap`, `chart`, `keys` and `format`
 * @returns the file, with `errors` for what was left out or moved
 * @example
 * const file = MidiFile.fromEvents(
 *   [
 *     { value: "C4", start: 0, duration: 1 },
 *     { value: "E4", start: [3, 2], duration: [1, 2], velocity: 80 },
 *   ],
 *   { beatMap: BeatMap.fromTempos([{ position: 0, qpm: 90 }]) },
 * );
 * file.tracks[0].events.map((e) => e.type);
 * // => ["setTempo", "noteOn", "noteOff", "noteOn", "noteOff", "endOfTrack"]
 * writeFileSync("song.mid", MidiFile.write(file));
 */
export function fromEvents(
  events: WriteNote[],
  options: FromEventsOptions = {},
): MidiFile {
  const opts = options && typeof options === "object" ? options : {};
  const ppq = opts.ppq ?? 480;
  if (!Number.isInteger(ppq) || ppq < 1 || ppq > 0x7fff)
    return { ...EMPTY, errors: ["ppq isn't an integer from 1 to 32767"] };
  const errors: string[] = [];
  const leftOut = new Map<string, number>();
  const leaveOut = (reason: string) =>
    leftOut.set(reason, (leftOut.get(reason) ?? 0) + 1);
  let moved = 0;
  // a time value in ticks, not rounded (NaN if it isn't one)
  const exact = (value: TimeValue): number => {
    if (typeof value === "number") return value * ppq;
    const f = fraction(value);
    return f ? (f[0] * ppq) / f[1] : NaN;
  };
  const onGrid = (ticks: number) => Math.abs(ticks - Math.round(ticks)) < 1e-6;
  const tickAt = (ticks: number) => {
    if (!onGrid(ticks)) moved++;
    return Math.max(0, Math.round(ticks));
  };

  const notes: Omit<MidiNote, "unclosed">[] = [];
  // the program each note asks for (-1: keep its channel's)
  const programs: number[] = [];
  for (const e of Array.isArray(events) ? events : []) {
    const value = e && typeof e === "object" ? e.value : null;
    const note =
      typeof value === "number" || typeof value === "string"
        ? toMidi(value)
        : null;
    if (note === null || !Number.isInteger(note) || note < 0 || note > 127) {
      leaveOut("whose value isn't a MIDI note or a note name with octave");
      continue;
    }
    const start = exact(e.start);
    const length = exact(e.duration);
    if (!Number.isFinite(start + length) || start < 0 || length < 0) {
      leaveOut("without a valid start (from 0) and duration");
      continue;
    }
    const channel = e.channel ?? 0;
    if (!Number.isInteger(channel) || channel < 0 || channel > 15) {
      leaveOut("with a channel that isn't 0 to 15");
      continue;
    }
    const track = e.track ?? 0;
    if (!Number.isInteger(track) || track < 0 || track >= 0xffff) {
      leaveOut("with a track that isn't an integer from 0 to 65534");
      continue;
    }
    let tick = Math.round(start);
    let end = Math.round(start + length);
    if (
      !onGrid(start) ||
      !onGrid(start + length) ||
      (length > 0 && end === tick)
    ) {
      moved++;
      if (length > 0 && end === tick) end = tick + 1;
    }
    const velocity =
      typeof e.velocity === "number" && Number.isFinite(e.velocity)
        ? clamp(e.velocity, 1, 127)
        : 100;
    const program =
      e.program === undefined
        ? -1
        : Number.isInteger(e.program) && e.program >= 0 && e.program <= 127
          ? e.program
          : NaN;
    if (Number.isNaN(program)) {
      leaveOut("with a program that isn't 0 to 127");
      continue;
    }
    notes.push({
      tick,
      ticks: end - tick,
      note,
      velocity,
      channel,
      track,
      program: Math.max(program, 0),
    });
    programs.push(program);
  }
  for (const [reason, n] of leftOut)
    errors.push(`${count(n, "event")} ${reason}: left out`);

  // tempo, time signatures and keys: track 0, the last one at a tick counts
  const conductor: MidiEvent[] = [];
  let musicEnd = 0;
  if (opts.beatMap !== undefined) {
    const at = new Map<number, number>();
    let slow = 0;
    tempos(opts.beatMap).forEach((t, i) => {
      const ticks = exact(t.position);
      const us = Math.round(60e6 / t.qpm);
      if (!Number.isFinite(ticks) || !(us > 0)) return;
      if (us > 0xffffff) slow++;
      at.set(i === 0 ? 0 : tickAt(ticks), Math.min(us, 0xffffff));
    });
    for (const [tick, us] of [...at].sort((a, b) => a[0] - b[0]))
      conductor.push({ tick, type: "setTempo", microsecondsPerQuarter: us });
    if (slow)
      errors.push(
        `${count(slow, "tempo")} slower than MIDI writes (3.58 quarter notes a minute): written at that tempo`,
      );
  }
  if (opts.chart !== undefined) {
    const bars = unroll(opts.chart);
    if (!bars.length)
      errors.push(
        "the chart doesn't play (see Chart.problems): no time signatures written",
      );
    const unwritten = new Set<string>();
    let meter = "";
    for (const bar of bars) {
      const barEnd = Math.round(exact(bar.start) + exact(bar.duration));
      if (barEnd > musicEnd) musicEnd = barEnd;
      if (bar.meter === meter) continue;
      meter = bar.meter;
      const m = /^(\d+(?:\+\d+)*)\/(\d+)$/.exec(meter);
      const numerator = m ? m[1].split("+").reduce((a, b) => a + +b, 0) : 0;
      const denominator = m ? +m[2] : 0;
      if (
        numerator < 1 ||
        numerator > 255 ||
        !Number.isInteger(Math.log2(denominator))
      ) {
        unwritten.add(meter);
        continue;
      }
      conductor.push({
        tick: tickAt(exact(bar.start)),
        type: "timeSignature",
        numerator,
        denominator,
        metronome: 24,
        thirtyseconds: 8,
      });
    }
    if (unwritten.size)
      errors.push(
        `the meters ${[...unwritten].map((m) => `"${m}"`).join(", ")} have no MIDI time signature: left out`,
      );
  }
  if (opts.keys !== undefined) {
    let bad = 0;
    for (const k of Array.isArray(opts.keys) ? opts.keys : []) {
      const key = keySignature(k?.value);
      const ticks = k ? exact(k.start) : NaN;
      if (!key || !Number.isFinite(ticks) || ticks < 0) bad++;
      else
        conductor.push({ tick: tickAt(ticks), type: "keySignature", ...key });
    }
    if (bad)
      errors.push(
        `${count(bad, "key")} not "<tonic> major" or "<tonic> minor" (up to 7 sharps or flats) at a valid start: left out`,
      );
  }
  if (moved)
    errors.push(
      `${count(moved, "event")} off the grid of ${ppq} ticks a quarter note: moved to the nearest tick`,
    );

  // the tracks: at a tick, the tempo, time and key signatures first, then
  // the notes that end, the notes that start (those that end first, first),
  // and the notes of length 0
  const format =
    opts.format === 0 || opts.format === 1
      ? opts.format
      : notes.some((n) => n.track > 0)
        ? 1
        : 0;
  const trackOf = (n: { track: number }) => (format === 0 ? 0 : n.track);
  const trackCount = notes.reduce((m, n) => Math.max(m, trackOf(n) + 1), 1);
  type Entry = {
    tick: number;
    rank: number;
    a: number;
    b: number;
    e: MidiEvent;
  };
  const lists: Entry[][] = Array.from({ length: trackCount }, () => []);
  const RANK = { setTempo: 0, timeSignature: 1, keySignature: 2 } as const;
  conductor.forEach((e, i) =>
    lists[0].push({
      tick: e.tick,
      rank: RANK[e.type as keyof typeof RANK],
      a: i,
      b: 0,
      e,
    }),
  );
  // a program change where a note's channel changes program, in each track
  // (a channel plays one program at a time: notes of a channel that start
  // together with different programs all get the last one)
  const current = new Map<number, number>();
  notes
    .map((n, i) => ({ n, program: programs[i] }))
    .filter((x) => x.program >= 0)
    .sort((x, y) => x.n.tick - y.n.tick)
    .forEach(({ n, program }) => {
      const key = trackOf(n) * 16 + n.channel;
      if ((current.get(key) ?? 0) === program) return;
      current.set(key, program);
      lists[trackOf(n)].push({
        tick: n.tick,
        rank: 4,
        a: -1,
        b: 0,
        e: { tick: n.tick, type: "programChange", channel: n.channel, program },
      });
    });
  for (const n of notes) {
    const { tick, ticks, note, velocity, channel } = n;
    const end = tick + ticks;
    const list = lists[trackOf(n)];
    const key = (channel << 7) | note;
    list.push({
      tick,
      rank: 4,
      a: end,
      b: key,
      e: { tick, type: "noteOn", channel, note, velocity },
    });
    list.push({
      tick: end,
      rank: ticks ? 3 : 5,
      a: key,
      b: 0,
      e: { tick: end, type: "noteOff", channel, note, velocity: 64 },
    });
  }
  const end = lists.reduce(
    (m, list) => list.reduce((m2, x) => Math.max(m2, x.tick), m),
    musicEnd,
  );
  const tracks: MidiTrack[] = lists.map((list) => {
    list.sort(
      (x, y) => x.tick - y.tick || x.rank - y.rank || x.a - y.a || x.b - y.b,
    );
    const events = list.map((x) => x.e);
    events.push({ tick: end, type: "endOfTrack" });
    return { name: "", events, end };
  });
  return { format, ppq, tracks, errors };
}

/** A key, "Eb major" or "C minor", as a MIDI key signature (or null). */
function keySignature(
  value: unknown,
): { sharps: number; minor: boolean } | null {
  const m =
    typeof value === "string"
      ? /^\s*([a-g])(#|b)?\s+(major|minor)\s*$/i.exec(value)
      : null;
  if (!m) return null;
  const minor = m[3].toLowerCase() === "minor";
  const tonic = m[1].toUpperCase() + (m[2] ?? "");
  const i = (minor ? MINOR : MAJOR).indexOf(tonic);
  return i < 0 ? null : { sharps: i - 7, minor };
}

/** "1 event", "3 events" */
function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** A number rounded and clamped to a range (the minimum if it isn't one). */
function clamp(n: number, min: number, max: number): number {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min;
}

function bytesOf(data: unknown): number[] {
  return Array.isArray(data) || data instanceof Uint8Array
    ? Array.from(data, (b: number) => clamp(b, 0, 255))
    : [];
}

/** A byte per character, as `read` reads text; UTF-8 if one is past 255. */
function encodeText(s: unknown): number[] {
  const value = typeof s === "string" ? s : "";
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code > 255) return Array.from(new TextEncoder().encode(value));
    bytes.push(code);
  }
  return bytes;
}

const MAX_DELTA = 0x0fffffff;

/** A growing buffer of bytes. */
class Bytes {
  private buffer = new Uint8Array(1024);
  length = 0;
  byte(b: number) {
    if (this.length === this.buffer.length) {
      const bigger = new Uint8Array(this.buffer.length * 2);
      bigger.set(this.buffer);
      this.buffer = bigger;
    }
    this.buffer[this.length++] = b;
  }
  u16(n: number) {
    this.byte((n >> 8) & 255);
    this.byte(n & 255);
  }
  u32(n: number) {
    this.u16((n >>> 16) & 0xffff);
    this.u16(n & 0xffff);
  }
  setU32(at: number, n: number) {
    this.buffer[at] = (n >>> 24) & 255;
    this.buffer[at + 1] = (n >>> 16) & 255;
    this.buffer[at + 2] = (n >>> 8) & 255;
    this.buffer[at + 3] = n & 255;
  }
  vlq(n: number) {
    if (n >= 1 << 21) this.byte(((n >> 21) & 0x7f) | 0x80);
    if (n >= 1 << 14) this.byte(((n >> 14) & 0x7f) | 0x80);
    if (n >= 1 << 7) this.byte(((n >> 7) & 0x7f) | 0x80);
    this.byte(n & 0x7f);
  }
  /**
   * The time to the next event: one longer than a delta can say (0x0fffffff
   * ticks) is split with empty text events
   */
  delta(n: number) {
    while (n > MAX_DELTA) {
      this.vlq(MAX_DELTA);
      this.meta(0x01, []);
      n -= MAX_DELTA;
    }
    this.vlq(n);
  }
  text(s: string) {
    for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i));
  }
  meta(type: number, data: number[]) {
    this.byte(0xff);
    this.byte(type);
    this.vlq(data.length);
    for (const b of data) this.byte(b);
  }
  bytes(): Uint8Array {
    return this.buffer.slice(0, this.length);
  }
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
