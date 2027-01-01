import * as BeatMap from "@tonaljs/beat-map";
import * as Chart from "@tonaljs/chart";
import * as Events from "@tonaljs/events";
import { describe, expect, test } from "vitest";
import * as MidiFile from "./index";

// MIDI files made by hand: a header and tracks of [delta, ...bytes] events
const vlq = (n: number): number[] => {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [
  (n >>> 24) & 255,
  (n >>> 16) & 255,
  (n >>> 8) & 255,
  n & 255,
];
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
type Ev = [number, ...number[]];
const track = (events: Ev[], end = true) => {
  const body = events.flatMap(([delta, ...bytes]) => [...vlq(delta), ...bytes]);
  if (end) body.push(0, 0xff, 0x2f, 0);
  return [0x4d, 0x54, 0x72, 0x6b, ...u32(body.length), ...body];
};
const smf = (
  format: number,
  division: number,
  tracks: number[][],
  count = tracks.length,
) =>
  new Uint8Array([
    0x4d,
    0x54,
    0x68,
    0x64,
    ...u32(6),
    ...u16(format),
    ...u16(count),
    ...u16(division),
    ...tracks.flat(),
  ]);
const tempo = (us: number): number[] => [
  0xff,
  0x51,
  3,
  (us >> 16) & 255,
  (us >> 8) & 255,
  us & 255,
];
const meter = (n: number, d: number): number[] => [
  0xff,
  0x58,
  4,
  n,
  Math.log2(d),
  24,
  8,
];
const name = (s: string): number[] => [
  0xff,
  0x03,
  s.length,
  ...[...s].map((c) => c.charCodeAt(0)),
];
const key = (sharps: number, minor = 0): number[] => [
  0xff,
  0x59,
  2,
  sharps & 255,
  minor,
];

// a song: a tempo track (120, then 60 at bar 2; 4/4 then 3/4 at bar 3; Eb major)
// and a piano track: C4 E4 on the first two beats, running status, note-on
// velocity 0 as note-off
const song = smf(1, 480, [
  track([
    [0, ...name("Tempo")],
    [0, ...tempo(500000)],
    [0, ...meter(4, 4)],
    [0, ...key(-3)],
    [1920, ...tempo(1000000)],
    [1920, ...meter(3, 4)],
  ]),
  track([
    [0, ...name("Piano")],
    [0, 0xc0, 0],
    [0, 0x90, 60, 90],
    [480, 60, 0],
    [0, 64, 80],
    [480, 0x80, 64, 0],
    [2880, 0x90, 67, 100],
    [1440, 0x80, 67, 0],
  ]),
]);

describe("@tonaljs/midi-file", () => {
  describe("read", () => {
    test("header and tracks", () => {
      const file = MidiFile.read(song);
      expect(file.format).toBe(1);
      expect(file.ppq).toBe(480);
      expect(file.smpte).toBeUndefined();
      expect(file.errors).toEqual([]);
      expect(file.tracks.map((t) => t.name)).toEqual(["Tempo", "Piano"]);
      expect(file.tracks[0].events).toEqual([
        { tick: 0, type: "trackName", text: "Tempo" },
        { tick: 0, type: "setTempo", microsecondsPerQuarter: 500000 },
        {
          tick: 0,
          type: "timeSignature",
          numerator: 4,
          denominator: 4,
          metronome: 24,
          thirtyseconds: 8,
        },
        { tick: 0, type: "keySignature", sharps: -3, minor: false },
        { tick: 1920, type: "setTempo", microsecondsPerQuarter: 1000000 },
        {
          tick: 3840,
          type: "timeSignature",
          numerator: 3,
          denominator: 4,
          metronome: 24,
          thirtyseconds: 8,
        },
        { tick: 3840, type: "endOfTrack" },
      ]);
      expect(file.tracks[0].end).toBe(3840);
    });

    test("running status and note-ons with velocity 0, kept as written", () => {
      const events = MidiFile.read(song).tracks[1].events;
      expect(events.slice(1, 5)).toEqual([
        { tick: 0, type: "programChange", channel: 0, program: 0 },
        { tick: 0, type: "noteOn", channel: 0, note: 60, velocity: 90 },
        { tick: 480, type: "noteOn", channel: 0, note: 60, velocity: 0 },
        { tick: 480, type: "noteOn", channel: 0, note: 64, velocity: 80 },
      ]);
    });

    test("every channel event", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [0, 0xa1, 60, 30],
            [0, 0xb1, 7, 100],
            [0, 0xd1, 50],
            [0, 0xe1, 0, 64],
            [0, 0xe1, 0x7f, 0x7f],
            [0, 0xe1, 0, 0],
          ]),
        ]),
      );
      expect(file.tracks[0].events.slice(0, 6)).toEqual([
        { tick: 0, type: "polyAftertouch", channel: 1, note: 60, pressure: 30 },
        {
          tick: 0,
          type: "controlChange",
          channel: 1,
          controller: 7,
          value: 100,
        },
        { tick: 0, type: "channelAftertouch", channel: 1, pressure: 50 },
        { tick: 0, type: "pitchBend", channel: 1, value: 0 },
        { tick: 0, type: "pitchBend", channel: 1, value: 8191 },
        { tick: 0, type: "pitchBend", channel: 1, value: -8192 },
      ]);
    });

    test("a system exclusive message in the middle of a track", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [0, 0x90, 60, 100],
            [10, 0xf0, 5, 0x7e, 0x7f, 0x09, 0x01, 0xf7],
            [86, 0x80, 60, 0],
            [0, 0x90, 62, 100],
            [96, 0x80, 62, 0],
          ]),
        ]),
      );
      expect(file.errors).toEqual([]);
      expect(file.tracks[0].events[1]).toEqual({
        tick: 10,
        type: "sysex",
        data: [0x7e, 0x7f, 0x09, 0x01, 0xf7],
      });
      expect(
        MidiFile.notes(file).map((n) => [n.note, n.tick, n.ticks]),
      ).toEqual([
        [60, 0, 96],
        [62, 96, 96],
      ]);
    });

    test("running status after a meta event", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [0, 0x90, 60, 100],
            [0, ...name("x")],
            [96, 60, 0],
          ]),
        ]),
      );
      expect(file.errors).toEqual([]);
      expect(
        MidiFile.notes(file).map((n) => [n.note, n.tick, n.ticks]),
      ).toEqual([[60, 0, 96]]);
    });

    test("text, unknown meta events and chunks", () => {
      const file = MidiFile.read(
        new Uint8Array([
          ...smf(0, 96, [], 1),
          ...[0x58, 0x46, 0x49, 0x4e, ...u32(2), 1, 2], // an unknown chunk, skipped
          ...track([
            [0, 0xff, 0x01, 2, 0x68, 0x69],
            [0, 0xff, 0x06, 1, 0x41],
            [0, 0xff, 0x21, 1, 0],
          ]),
        ]),
      );
      expect(file.errors).toEqual([]);
      expect(file.tracks[0].events.slice(0, 3)).toEqual([
        { tick: 0, type: "text", text: "hi" },
        { tick: 0, type: "marker", text: "A" },
        { tick: 0, type: "meta", metaType: 0x21, data: [0] },
      ]);
    });

    test("a truncated track, and tracks missing", () => {
      const bytes = smf(
        1,
        96,
        [
          track([
            [0, 0x90, 60, 100],
            [96, 0x80, 60, 0],
          ]),
        ],
        3,
      );
      const file = MidiFile.read(bytes.subarray(0, bytes.length - 6));
      expect(file.errors).toEqual([
        "track 0: truncated",
        "track 0: an event past the end",
        "2 of 3 tracks missing",
      ]);
      // what was read is kept: the note-on, closed where the track ends, at
      // its last event (the time of the event it couldn't read isn't counted)
      expect(file.tracks[0].end).toBe(0);
      expect(MidiFile.notes(file)).toEqual([
        {
          tick: 0,
          ticks: 0,
          note: 60,
          velocity: 100,
          channel: 0,
          track: 0,
          program: 0,
          unclosed: true,
        },
      ]);
    });

    test("a data byte without a status", () => {
      const file = MidiFile.read(smf(0, 96, [track([[0, 60, 100]])]));
      expect(file.errors).toEqual([
        "track 0: a data byte without a status at 23",
      ]);
    });

    test("frames (SMPTE)", () => {
      const file = MidiFile.read(smf(0, (0xe7 << 8) | 40, [track([])]));
      expect(file.ppq).toBe(0);
      expect(file.smpte).toEqual({ framesPerSecond: 25, ticksPerFrame: 40 });
      expect(MidiFile.events(file)).toEqual([]);
      expect(MidiFile.beatMap(file)).toEqual([]);
      expect(MidiFile.chart(file).empty).toBe(true);
    });

    test("not a MIDI file", () => {
      expect(MidiFile.read(new Uint8Array([1, 2, 3])).errors).toEqual([
        "not a MIDI file (no MThd header)",
      ]);
      expect(MidiFile.read(null as never).errors).toEqual(["not bytes"]);
      expect(MidiFile.read(song.buffer as ArrayBuffer).ppq).toBe(480);
    });
  });

  describe("notes", () => {
    test("each note-on with its note-off", () => {
      expect(MidiFile.notes(MidiFile.read(song))).toEqual([
        {
          tick: 0,
          ticks: 480,
          note: 60,
          velocity: 90,
          channel: 0,
          track: 1,
          program: 0,
        },
        {
          tick: 480,
          ticks: 480,
          note: 64,
          velocity: 80,
          channel: 0,
          track: 1,
          program: 0,
        },
        {
          tick: 3840,
          ticks: 1440,
          note: 67,
          velocity: 100,
          channel: 0,
          track: 1,
          program: 0,
        },
      ]);
    });

    // C4 on at 0 and again at 48, one note-off at 96 and one at 144
    const overlap = MidiFile.read(
      smf(0, 96, [
        track([
          [0, 0x90, 60, 100],
          [48, 0x90, 60, 80],
          [48, 0x80, 60, 0],
          [48, 0x80, 60, 0],
        ]),
      ]),
    );

    test("a pitch played again while it sounds: stack", () => {
      expect(
        MidiFile.notes(overlap).map((n) => [n.tick, n.ticks, n.velocity]),
      ).toEqual([
        [0, 96, 100],
        [48, 96, 80],
      ]);
    });

    test("a pitch played again while it sounds: retrigger", () => {
      const notes = MidiFile.notes(overlap, { pairing: "retrigger" });
      expect(notes.map((n) => [n.tick, n.ticks, n.velocity])).toEqual([
        [0, 48, 100],
        [48, 48, 80],
      ]);
    });

    test("a note-on with no note-off, a note-off with nothing sounding, length 0", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [0, 0x80, 62, 0],
            [0, 0x90, 60, 100],
            [0, 0x80, 60, 0],
            [0, 0x90, 64, 100],
            [192, 0xb0, 7, 100],
          ]),
        ]),
      );
      expect(MidiFile.notes(file)).toEqual([
        {
          tick: 0,
          ticks: 0,
          note: 60,
          velocity: 100,
          channel: 0,
          track: 0,
          program: 0,
        },
        {
          tick: 0,
          ticks: 192,
          note: 64,
          velocity: 100,
          channel: 0,
          track: 0,
          program: 0,
          unclosed: true,
        },
      ]);
    });

    test("tracks and channels apart", () => {
      const file = MidiFile.read(
        smf(1, 96, [
          track([
            [0, 0x90, 60, 100],
            [0, 0x91, 60, 100],
            [96, 0x80, 60, 0],
            [96, 0x81, 60, 0],
          ]),
          track([
            [48, 0x90, 60, 100],
            [48, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(
        MidiFile.notes(file).map((n) => [n.track, n.channel, n.tick, n.ticks]),
      ).toEqual([
        [0, 0, 0, 96],
        [0, 1, 0, 192],
        [1, 0, 48, 48],
      ]);
    });
  });

  describe("events", () => {
    test("program: its channel's, at the note-on, in its track", () => {
      const file = MidiFile.read(
        smf(1, 96, [
          track([
            [0, 0xc0, 33], // channel 0: bass
            [0, 0x90, 40, 100],
            [96, 0x80, 40, 0],
            [0, 0xc0, 34], // another bass from the next note on
            [0, 0x90, 41, 100],
            [0, 0x99, 36, 100], // drums: channel 9
            [96, 0x80, 41, 0],
            [0, 0x89, 36, 0],
          ]),
          // another track: channel 0 is a piano until it changes
          track([
            [0, 0x90, 60, 100],
            [96, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(
        MidiFile.events(file).map((e) => [
          e.value,
          e.track,
          e.channel,
          e.program,
        ]),
      ).toEqual([
        [40, 0, 0, 33],
        [60, 1, 0, 0],
        [36, 0, 9, 0],
        [41, 0, 0, 34],
      ]);
    });

    test("notes in quarter notes", () => {
      expect(MidiFile.events(MidiFile.read(song))).toEqual([
        {
          value: 60,
          start: [0, 1],
          duration: [1, 1],
          velocity: 90,
          channel: 0,
          track: 1,
          program: 0,
        },
        {
          value: 64,
          start: [1, 1],
          duration: [1, 1],
          velocity: 80,
          channel: 0,
          track: 1,
          program: 0,
        },
        {
          value: 67,
          start: [8, 1],
          duration: [3, 1],
          velocity: 100,
          channel: 0,
          track: 1,
          program: 0,
        },
      ]);
    });

    test("origin", () => {
      const events = MidiFile.events(MidiFile.read(song), { origin: 240 });
      expect(events.map((e) => e.start)).toEqual([
        [-1, 2],
        [1, 2],
        [15, 2],
      ]);
      expect(MidiFile.events(MidiFile.read(song), { origin: 0.5 })).toEqual([]);
    });
  });

  describe("beatMap", () => {
    test("from the tempo events", () => {
      const map = MidiFile.beatMap(MidiFile.read(song));
      expect(map).toEqual([
        { position: [0, 1], time: 0 },
        { position: [4, 1], time: 2 },
        { position: [5, 1], time: 3 },
      ]);
      expect(BeatMap.toSeconds(map, 8)).toBe(6);
      expect(BeatMap.tempos(map).map((t) => t.qpm)).toEqual([120, 60]);
    });

    test("120 before the first tempo event; the last of two at one tick", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [192, ...tempo(1000000)],
            [0, ...tempo(250000)],
          ]),
        ]),
      );
      expect(MidiFile.beatMap(file)).toEqual([
        { position: [0, 1], time: 0 },
        { position: [2, 1], time: 1 },
        { position: [3, 1], time: 1.25 },
      ]);
      expect(MidiFile.beatMap(MidiFile.read(smf(0, 96, [track([])])))).toEqual([
        { position: [0, 1], time: 0 },
        { position: [1, 1], time: 0.5 },
      ]);
    });

    test("origin: positions from it, the file's times", () => {
      const map = MidiFile.beatMap(MidiFile.read(song), { origin: 480 });
      expect(map[0]).toEqual({ position: [-1, 1], time: 0 });
      expect(BeatMap.toSeconds(map, 0)).toBe(0.5);
    });
  });

  describe("chart", () => {
    test("bars from the time signatures", () => {
      const chart = MidiFile.chart(MidiFile.read(song));
      // the last note ends with the third bar
      expect(chart.bars.map((b) => b.meter)).toEqual(["4/4", "4/4", "3/4"]);
      expect(chart.problems).toEqual([]);
      expect(Chart.problems(chart)).toEqual([]);
      expect(Chart.unroll(chart).map((b) => b.start)).toEqual([
        [0, 1],
        [4, 1],
        [8, 1],
      ]);
    });

    test("4/4 when there's none; a short bar where a meter changes mid-bar", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [192, ...meter(3, 4)],
            [0, 0x90, 60, 100],
            [288, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(MidiFile.chart(file).bars.map((b) => b.meter)).toEqual([
        "2/4",
        "3/4",
      ]);
      const none = MidiFile.read(
        smf(0, 96, [
          track([
            [0, 0x90, 60, 100],
            [500, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(MidiFile.chart(none).bars.map((b) => b.meter)).toEqual([
        "4/4",
        "4/4",
      ]);
    });

    test("a note of length 0 at the end starts in a bar", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [384, 0x90, 60, 100],
            [0, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(MidiFile.chart(file).bars.map((b) => b.meter)).toEqual([
        "4/4",
        "4/4",
      ]);
    });

    test("origin", () => {
      const chart = MidiFile.chart(MidiFile.read(song), { origin: 1920 });
      expect(chart.bars.map((b) => b.meter)).toEqual(["4/4", "3/4"]);
    });

    test("a time signature off a bar line moves to the nearest one", () => {
      // a 3/4 one tick into a 4/4 bar: back to the bar line
      const early = MidiFile.read(
        smf(0, 96, [
          track([
            [385, ...meter(3, 4)],
            [0, 0x90, 60, 100],
            [287, 0x80, 60, 0],
          ]),
        ]),
      );
      const chart = MidiFile.chart(early);
      expect(chart.problems).toEqual([
        "the 3/4 at tick 385 isn't on a bar line: moved to tick 384, 1/96 of a quarter note earlier",
      ]);
      expect(chart.bars.map((b) => b.meter)).toEqual(["4/4", "3/4"]);
      // one tick before a bar line: forward to it
      const late = MidiFile.read(
        smf(0, 96, [
          track([
            [383, ...meter(3, 4)],
            [1, 0x90, 60, 100],
            [288, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(MidiFile.chart(late).bars.map((b) => b.meter)).toEqual([
        "4/4",
        "3/4",
      ]);
      // at tick 1: the 4/4 before it is gone
      const first = MidiFile.read(
        smf(0, 96, [
          track([
            [1, ...meter(3, 4)],
            [0, 0x90, 60, 100],
            [288, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(MidiFile.chart(first).bars.map((b) => b.meter)).toEqual([
        "3/4",
        "3/4",
      ]);
    });

    test("no more bars than Chart.unroll plays", () => {
      // a note at tick 2^27 (a damaged delta): 349,525 bars of 4/4 at 96 a quarter
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [0x7ffffff, 0x90, 60, 100],
            [1, 0x80, 60, 0],
          ]),
        ]),
      );
      const chart = MidiFile.chart(file);
      expect(chart.bars.length).toBe(100000);
      expect(chart.problems).toEqual([
        "more than 100000 bars: the chart stops there (the file goes on to tick 134217728)",
      ]);
      expect(Chart.unroll(chart).length).toBe(100000);
    });

    test("the bars end with the last note, not with a track that ends later", () => {
      const file = MidiFile.read(
        smf(1, 96, [
          track([
            [0, ...tempo(500000)],
            [100000, 0xff, 0x01, 0],
          ]),
          track([
            [0, 0x90, 60, 100],
            [384, 0x80, 60, 0],
          ]),
        ]),
      );
      expect(MidiFile.chart(file).bars.length).toBe(1);
    });
  });

  describe("pedals and sustain", () => {
    // ppq 96: the pedal of channel 0 down from 0 to 4 quarters (a second
    // "down" ignored), of channel 1 from 1, never released; C3 and G3 on
    // channel 0 released while it's down, E4 on channel 1
    const pedalled = smf(0, 96, [
      track([
        [0, 0xb0, 64, 127],
        [0, 0x90, 48, 80],
        [48, 0x80, 48, 0],
        [48, 0xb1, 64, 100],
        [0, 0xb0, 64, 90],
        [0, 0x90, 55, 80],
        [0, 0x91, 64, 70],
        [48, 0x80, 55, 0],
        [0, 0x81, 64, 0],
        [240, 0xb0, 64, 0],
        [96, 0x90, 48, 80],
        [96, 0x80, 48, 0],
      ]),
    ]);

    test("pedals: spans by channel", () => {
      const file = MidiFile.read(pedalled);
      expect(MidiFile.pedals(file)).toEqual([
        { start: [0, 1], duration: [4, 1], channel: 0 },
        { start: [1, 1], duration: [5, 1], channel: 1 },
      ]);
      // with a threshold of 95, the 90 of channel 0 puts its pedal up
      expect(MidiFile.pedals(file, { threshold: 95 })).toEqual([
        { start: [0, 1], duration: [1, 1], channel: 0 },
        { start: [1, 1], duration: [5, 1], channel: 1 },
      ]);
      expect(MidiFile.pedals(file, { threshold: 101 })).toEqual([
        { start: [0, 1], duration: [1, 1], channel: 0 },
      ]);
      expect(MidiFile.pedals(file, { origin: 96 })[0].start).toEqual([-1, 1]);
    });

    test("events with sustain: each channel with its pedal", () => {
      const file = MidiFile.read(pedalled);
      const key = MidiFile.events(file);
      expect(key.map((e) => [e.value, e.duration])).toEqual([
        [48, [1, 2]],
        [55, [1, 2]],
        [64, [1, 2]],
        [48, [1, 1]],
      ]);
      expect(
        MidiFile.events(file, { sustain: true }).map((e) => [
          e.value,
          e.duration,
          e.keyDuration,
        ]),
      ).toEqual([
        [48, [4, 1], [1, 2]],
        [55, [3, 1], [1, 2]],
        [64, [5, 1], [1, 2]],
        [48, [1, 1], undefined],
      ]);
      // a file without a pedal: the same events
      expect(MidiFile.events(MidiFile.read(song), { sustain: true })).toEqual(
        MidiFile.events(MidiFile.read(song)),
      );
    });

    test("events with sustain are Events.sustain, channel by channel", () => {
      // absolute ticks, in two tracks: retriggers, a note played over itself,
      // releases at the pedal's edges, a pedal up and down at one tick, a
      // pedal never released, a grace note, the same note on another channel
      const at = (events: [number, number, number, number][]) =>
        events
          .sort((a, b) => a[0] - b[0])
          .map(([t, ...rest], i, all): Ev => [
            t - (i ? all[i - 1][0] : 0),
            ...rest,
          ]);
      const file = MidiFile.read(
        smf(1, 96, [
          track(
            at([
              [0, 0xb0, 64, 127],
              [0, 0x90, 60, 80],
              [48, 0x80, 60, 0],
              [72, 0x90, 60, 80],
              [72, 0x80, 60, 0],
              [96, 0x90, 60, 80],
              [96, 0x90, 62, 80],
              [144, 0x80, 62, 0],
              [20, 0x90, 67, 80],
              [30, 0x90, 67, 80],
              [40, 0x80, 67, 0],
              [50, 0x80, 67, 0],
              [192, 0xb0, 64, 0],
              [192, 0xb0, 64, 127],
              [192, 0x80, 60, 0],
              [200, 0x90, 64, 80],
              [240, 0x80, 64, 0],
              [288, 0xb0, 64, 0],
              [288, 0x90, 65, 80],
              [300, 0x80, 65, 0],
              [400, 0x90, 64, 80],
              [410, 0x80, 64, 0],
            ]),
          ),
          track(
            at([
              [0, 0x91, 60, 80],
              [10, 0x81, 60, 0],
              [5, 0xb1, 64, 127],
              [50, 0xb1, 64, 0],
              [300, 0xb1, 64, 127],
              [310, 0x91, 60, 80],
              [320, 0x81, 60, 0],
              [480, 0x91, 61, 80],
              [490, 0x81, 61, 0],
            ]),
          ),
        ]),
      );
      for (const origin of [0, 96]) {
        const events = MidiFile.events(file, { origin });
        const pedals = MidiFile.pedals(file, { origin });
        const reference = [...events];
        for (const channel of [0, 1]) {
          const indexes = events.flatMap((e, i) =>
            e.channel === channel ? [i] : [],
          );
          const held = Events.sustain(
            indexes.map((i) => events[i]),
            pedals.filter((p) => p.channel === channel),
          );
          indexes.forEach((i, k) => (reference[i] = held[k]));
        }
        const sustained = MidiFile.events(file, { origin, sustain: true });
        expect(sustained).toEqual(reference);
        expect(sustained.filter((e) => e.keyDuration).length).toBe(7);
      }
    });
  });

  describe("keys", () => {
    test("key signatures", () => {
      expect(MidiFile.keys(MidiFile.read(song))).toEqual([
        { value: "Eb major", start: [0, 1], sharps: -3, minor: false },
      ]);
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [0, ...key(0, 1)],
            [96, ...key(4)],
            [0, ...key(9)],
          ]),
        ]),
      );
      expect(MidiFile.keys(file).map((k) => [k.value, k.start])).toEqual([
        ["A minor", [0, 1]],
        ["E major", [1, 1]],
      ]);
    });
  });

  describe("write", () => {
    // what read gives back of a file written: the same, without errors
    const again = (file: MidiFile.MidiFile) =>
      MidiFile.read(MidiFile.write(file));

    test("read, write and read again gives the same file", () => {
      const fixtures = [
        song,
        smf(0, 96, [
          track([
            [0, 0xa1, 60, 30],
            [0, 0xb1, 7, 100],
            [0, 0xd1, 50],
            [0, 0xe1, 0, 64],
            [0, 0xe1, 0x7f, 0x7f],
            [0, 0xe1, 0, 0],
            [10, 0xf0, 5, 0x7e, 0x7f, 0x09, 0x01, 0xf7],
            [0, 0xf7, 2, 0x43, 0x12],
            [0, 0xff, 0x01, 2, 0x68, 0xe9],
            [0, 0xff, 0x06, 1, 0x41],
            [0, 0xff, 0x21, 1, 0],
            [0, 0xff, 0xf0, 2, 0x41, 0x10],
            [0, ...key(3, 1)],
            [5, 0x81, 60, 64],
          ]),
        ]),
        smf(0, (0xe7 << 8) | 40, [track([[0, 0x90, 60, 100]])]),
        smf(2, 960, [
          track([
            [0, 0x90, 60, 100],
            [960, 0x80, 60, 0],
          ]),
          track([]),
        ]),
      ];
      for (const bytes of fixtures) {
        const file = MidiFile.read(bytes);
        expect(file.errors).toEqual([]);
        expect(again(file)).toEqual(file);
      }
    });

    test("the bytes: header, tracks, no running status, end of track", () => {
      const file = MidiFile.read(
        smf(0, 96, [
          track([
            [0, 0x90, 60, 100],
            [96, 60, 0],
          ]),
        ]),
      );
      expect([...MidiFile.write(file)]).toEqual([
        ...[0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96],
        ...[0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 12],
        ...[0, 0x90, 60, 100],
        ...[0x60, 0x90, 60, 0],
        ...[0, 0xff, 0x2f, 0],
      ]);
    });

    test("long deltas and lengths as variable-length quantities", () => {
      const text = "x".repeat(200);
      const file: MidiFile.MidiFile = {
        format: 0,
        ppq: 480,
        tracks: [
          {
            name: "",
            events: [
              { tick: 0x0fffffff, type: "text", text },
              { tick: 0x0fffffff, type: "endOfTrack" },
            ],
            end: 0x0fffffff,
          },
        ],
        errors: [],
      };
      expect(again(file)).toEqual(file);
      // a time longer than a delta can say: split with empty text events
      const far = again({
        ...file,
        tracks: [
          {
            name: "",
            events: [{ tick: 0x0fffffff * 2 + 5, type: "marker", text: "A" }],
            end: 0,
          },
        ],
      });
      expect(far.tracks[0].events).toEqual([
        { tick: 0x0fffffff, type: "text", text: "" },
        { tick: 0x0fffffff * 2, type: "text", text: "" },
        { tick: 0x0fffffff * 2 + 5, type: "marker", text: "A" },
        { tick: 0x0fffffff * 2 + 5, type: "endOfTrack" },
      ]);
    });

    test("a track's name, its end, its events sorted by tick", () => {
      const file = again({
        format: 0,
        ppq: 96,
        tracks: [
          {
            name: "Bass",
            events: [
              { tick: 96, type: "noteOff", channel: 0, note: 40, velocity: 0 },
              { tick: 0, type: "programChange", channel: 0, program: 32 },
              { tick: 0, type: "noteOn", channel: 0, note: 40, velocity: 90 },
              { tick: 10.4, type: "marker", text: "A" },
            ],
            end: 384,
          },
        ],
        errors: [],
      });
      expect(file.tracks[0]).toEqual({
        name: "Bass",
        events: [
          { tick: 0, type: "trackName", text: "Bass" },
          { tick: 0, type: "programChange", channel: 0, program: 32 },
          { tick: 0, type: "noteOn", channel: 0, note: 40, velocity: 90 },
          { tick: 10, type: "marker", text: "A" },
          { tick: 96, type: "noteOff", channel: 0, note: 40, velocity: 0 },
          { tick: 384, type: "endOfTrack" },
        ],
        end: 384,
      });
    });

    test("values out of range are clamped; text past 255 in UTF-8", () => {
      const file = again({
        format: 0,
        ppq: 96,
        tracks: [
          {
            name: "",
            events: [
              {
                tick: -5,
                type: "noteOn",
                channel: 20,
                note: 300,
                velocity: 64.6,
              },
              { tick: 0, type: "pitchBend", channel: 0, value: 10000 },
              { tick: 0, type: "lyric", text: "días ♪" },
            ],
            end: 0,
          },
        ],
        errors: [],
      });
      expect(file.tracks[0].events.slice(0, 3)).toEqual([
        { tick: 0, type: "noteOn", channel: 15, note: 127, velocity: 65 },
        { tick: 0, type: "pitchBend", channel: 0, value: 8191 },
        { tick: 0, type: "lyric", text: "dÃ­as â\u0099ª" },
      ]);
      const utf8 = file.tracks[0].events[2] as { text: string };
      expect(
        new TextDecoder().decode(
          Uint8Array.from(utf8.text, (c) => c.charCodeAt(0)),
        ),
      ).toBe("días ♪");
    });

    test("not a file: empty bytes", () => {
      const bad = [
        null,
        {},
        { format: 0, ppq: 0, tracks: [], errors: [] },
        { format: 0, ppq: 40000, tracks: [], errors: [] },
      ] as never[];
      for (const file of bad)
        expect(MidiFile.write(file)).toEqual(new Uint8Array(0));
    });
  });

  describe("fromEvents", () => {
    const back = (file: MidiFile.MidiFile) =>
      MidiFile.events(MidiFile.read(MidiFile.write(file)));

    test("notes to a file of one track", () => {
      const file = MidiFile.fromEvents([
        { value: "C4", start: 0, duration: 1 },
        { value: 64, start: [3, 2], duration: "1/2", velocity: 80, channel: 2 },
      ]);
      expect(file).toEqual({
        format: 0,
        ppq: 480,
        tracks: [
          {
            name: "",
            events: [
              { tick: 0, type: "noteOn", channel: 0, note: 60, velocity: 100 },
              {
                tick: 480,
                type: "noteOff",
                channel: 0,
                note: 60,
                velocity: 64,
              },
              { tick: 720, type: "noteOn", channel: 2, note: 64, velocity: 80 },
              {
                tick: 960,
                type: "noteOff",
                channel: 2,
                note: 64,
                velocity: 64,
              },
              { tick: 960, type: "endOfTrack" },
            ],
            end: 960,
          },
        ],
        errors: [],
      });
      expect(back(file)).toEqual([
        {
          value: 60,
          start: [0, 1],
          duration: [1, 1],
          velocity: 100,
          channel: 0,
          track: 0,
          program: 0,
        },
        {
          value: 64,
          start: [3, 2],
          duration: [1, 2],
          velocity: 80,
          channel: 2,
          track: 0,
          program: 0,
        },
      ]);
    });

    test("programs: a program change where a channel's changes", () => {
      const file = MidiFile.fromEvents([
        { value: 40, start: 0, duration: 1, program: 33 },
        { value: 41, start: 1, duration: 1, program: 33 },
        { value: 42, start: 2, duration: 1, program: 34 },
        { value: 60, start: 0, duration: 1, channel: 1 },
        { value: 62, start: 1, duration: 1, channel: 1, program: 0 },
      ]);
      expect(
        file.tracks[0].events
          .filter((e) => e.type === "programChange")
          .map((e) => [e.tick, (e as { program: number }).program]),
      ).toEqual([
        [0, 33],
        [960, 34],
      ]);
      expect(back(file).map((e) => [e.value, e.program])).toEqual([
        [40, 33],
        [60, 0],
        [41, 33],
        [62, 0],
        [42, 34],
      ]);
      expect(
        MidiFile.fromEvents([
          { value: 60, start: 0, duration: 1, program: 128 },
        ]).errors,
      ).toEqual(["1 event with a program that isn't 0 to 127: left out"]);
    });

    test("the notes of a file read come back the same", () => {
      const notes = MidiFile.events(MidiFile.read(song));
      const file = MidiFile.fromEvents(notes);
      expect(file.format).toBe(1);
      expect(file.tracks.length).toBe(2);
      expect(back(file)).toEqual(notes);
    });

    test("at one tick: notes that end, then notes that start, then notes of length 0", () => {
      const notes = [
        { value: 60, start: [0, 1], duration: [1, 1] },
        { value: 60, start: [1, 1], duration: [1, 1] },
        { value: 62, start: [1, 1], duration: [0, 1] },
        { value: 62, start: [1, 1], duration: [1, 2] },
        // overlapping notes of one pitch that end in the order they start
        { value: 64, start: [0, 1], duration: [2, 1] },
        { value: 64, start: [1, 1], duration: [2, 1] },
      ].map((n) => ({ ...n, velocity: 90, channel: 0, track: 0, program: 0 }));
      expect(back(MidiFile.fromEvents(notes))).toEqual(
        [...notes].sort(
          (a, b) =>
            a.start[0] / a.start[1] - b.start[0] / b.start[1] ||
            a.value - b.value,
        ),
      );
    });

    test("off the grid: the nearest tick, said in errors", () => {
      const file = MidiFile.fromEvents(
        [
          { value: 60, start: [1, 7], duration: [1, 7] },
          { value: 62, start: [2, 7], duration: [1, 7] },
          { value: 64, start: 0.5, duration: 0.0001 },
          { value: 65, start: 2, duration: 1 },
        ],
        { ppq: 96 },
      );
      expect(
        MidiFile.notes(file).map((n) => [n.note, n.tick, n.ticks]),
      ).toEqual(
        [
          [64, 48, 1],
          [60, 14, 13],
          [62, 27, 14],
          [65, 192, 96],
        ].sort((a, b) => a[1] - b[1]),
      );
      expect(file.errors).toEqual([
        "3 events off the grid of 96 ticks a quarter note: moved to the nearest tick",
      ]);
    });

    test("tracks and format", () => {
      const notes = [
        { value: 60, start: 0, duration: 1, track: 2 },
        { value: 36, start: 0, duration: 1, channel: 9, track: 1 },
      ];
      const one = MidiFile.fromEvents(notes);
      expect(one.format).toBe(1);
      expect(one.tracks.map((t) => t.events.length)).toEqual([1, 3, 3]);
      expect(back(one).map((e) => [e.value, e.channel, e.track])).toEqual([
        [36, 9, 1],
        [60, 0, 2],
      ]);
      const zero = MidiFile.fromEvents(notes, { format: 0 });
      expect(zero.format).toBe(0);
      expect(back(zero).map((e) => e.track)).toEqual([0, 0]);
    });

    test("tempo, time signatures and keys on track 0", () => {
      const file = MidiFile.fromEvents(
        [
          { value: 60, start: 0, duration: 1, track: 1 },
          { value: 60, start: 17, duration: 1, track: 1 },
        ],
        {
          beatMap: BeatMap.fromTempos([
            { position: 0, qpm: 120 },
            { position: 8, qpm: 60 },
          ]),
          chart: Chart.parse("|: C :| F | 3/4 G | C |"),
          keys: [
            { value: "Eb major", start: 0 },
            { value: "C minor", start: 4 },
          ],
        },
      );
      expect(file.errors).toEqual([]);
      const bytes = MidiFile.write(file);
      const read = MidiFile.read(bytes);
      expect(read.tracks[0].events.map((e) => [e.tick, e.type])).toEqual([
        [0, "setTempo"],
        [0, "timeSignature"],
        [0, "keySignature"],
        [1920, "keySignature"],
        [3840, "setTempo"],
        [5760, "timeSignature"],
        [8640, "endOfTrack"],
      ]);
      expect(MidiFile.beatMap(read)).toEqual([
        { position: [0, 1], time: 0 },
        { position: [8, 1], time: 4 },
        { position: [9, 1], time: 5 },
      ]);
      expect(MidiFile.chart(read).bars.map((b) => b.meter)).toEqual([
        "4/4",
        "4/4",
        "4/4",
        "3/4",
        "3/4",
      ]);
      expect(MidiFile.keys(read).map((k) => [k.value, k.start])).toEqual([
        ["Eb major", [0, 1]],
        ["C minor", [4, 1]],
      ]);
    });

    test("the first tempo from position 0", () => {
      const file = MidiFile.fromEvents([], {
        beatMap: [
          { position: [4, 1], time: 2 },
          { position: [5, 1], time: 3 },
          { position: [6, 1], time: 3.5 },
        ],
      });
      expect(file.tracks[0].events).toEqual([
        { tick: 0, type: "setTempo", microsecondsPerQuarter: 1000000 },
        { tick: 2400, type: "setTempo", microsecondsPerQuarter: 500000 },
        { tick: 2400, type: "endOfTrack" },
      ]);
    });

    test("what can't be written is left out and said", () => {
      const file = MidiFile.fromEvents(
        [
          { value: "C", start: 0, duration: 1 },
          { value: 128, start: 0, duration: 1 },
          { value: 60, start: -1, duration: 1 },
          { value: 60, start: 0, duration: "x" },
          { value: 60, start: 0, duration: 1, channel: 16 },
          { value: 60, start: 0, duration: 1, track: 1.5 },
          null,
          { value: 60, start: 0, duration: 1, velocity: 0 },
        ] as never[],
        {
          chart: Chart.parse("| 4/4 C | 5/6 C |"),
          keys: [
            { value: "D# major", start: 0 },
            { value: "D", start: 0 },
          ],
        },
      );
      expect(file.errors).toEqual([
        "3 events whose value isn't a MIDI note or a note name with octave: left out",
        "2 events without a valid start (from 0) and duration: left out",
        "1 event with a channel that isn't 0 to 15: left out",
        "1 event with a track that isn't an integer from 0 to 65534: left out",
        expect.stringContaining("5/6"),
        '2 keys not "<tonic> major" or "<tonic> minor" (up to 7 sharps or flats) at a valid start: left out',
      ]);
      expect(MidiFile.notes(file)).toEqual([
        {
          tick: 0,
          ticks: 480,
          note: 60,
          velocity: 1,
          channel: 0,
          track: 0,
          program: 0,
        },
      ]);
    });

    test("invalid ppq and events give an empty file", () => {
      expect(MidiFile.fromEvents([], { ppq: 0 })).toEqual({
        format: 0,
        ppq: 0,
        tracks: [],
        errors: ["ppq isn't an integer from 1 to 32767"],
      });
      expect(MidiFile.fromEvents(null as never).tracks[0].events).toEqual([
        { tick: 0, type: "endOfTrack" },
      ]);
    });
  });

  test("invalid files give empty values", () => {
    for (const bad of [null, {}, { tracks: [null] }] as never[]) {
      expect(MidiFile.notes(bad)).toEqual([]);
      expect(MidiFile.events(bad)).toEqual([]);
      expect(MidiFile.beatMap(bad)).toEqual([]);
      expect(MidiFile.chart(bad).empty).toBe(true);
      expect(MidiFile.keys(bad)).toEqual([]);
      expect(MidiFile.pedals(bad)).toEqual([]);
    }
  });
});
