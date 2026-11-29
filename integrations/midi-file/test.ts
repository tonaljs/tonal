import * as BeatMap from "@tonaljs/beat-map";
import * as Chart from "@tonaljs/chart";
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
        { tick: 0, ticks: 480, note: 60, velocity: 90, channel: 0, track: 1 },
        { tick: 480, ticks: 480, note: 64, velocity: 80, channel: 0, track: 1 },
        {
          tick: 3840,
          ticks: 1440,
          note: 67,
          velocity: 100,
          channel: 0,
          track: 1,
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
        { tick: 0, ticks: 0, note: 60, velocity: 100, channel: 0, track: 0 },
        {
          tick: 0,
          ticks: 192,
          note: 64,
          velocity: 100,
          channel: 0,
          track: 0,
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
    test("notes in quarter notes", () => {
      expect(MidiFile.events(MidiFile.read(song))).toEqual([
        {
          value: 60,
          start: [0, 1],
          duration: [1, 1],
          velocity: 90,
          channel: 0,
          track: 1,
        },
        {
          value: 64,
          start: [1, 1],
          duration: [1, 1],
          velocity: 80,
          channel: 0,
          track: 1,
        },
        {
          value: 67,
          start: [8, 1],
          duration: [3, 1],
          velocity: 100,
          channel: 0,
          track: 1,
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

  test("invalid files give empty values", () => {
    for (const bad of [null, {}, { tracks: [null] }] as never[]) {
      expect(MidiFile.notes(bad)).toEqual([]);
      expect(MidiFile.events(bad)).toEqual([]);
      expect(MidiFile.beatMap(bad)).toEqual([]);
      expect(MidiFile.chart(bad).empty).toBe(true);
      expect(MidiFile.keys(bad)).toEqual([]);
    }
  });
});
