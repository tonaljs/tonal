import * as Chart from "@tonaljs/chart";
import * as Time from "@tonaljs/time";
import { describe, expect, test } from "vitest";
import * as Events from "./index";
import type { Event } from "./index";

const ev = (
  value: string,
  start: [number, number],
  duration: [number, number],
  more: Record<string, unknown> = {},
): Event & Record<string, unknown> => ({ value, start, duration, ...more });

const values = (events: { value: unknown }[]) => events.map((e) => e.value);

describe("@tonaljs/events", () => {
  test("end", () => {
    expect(Events.end(ev("C4", [1, 1], [1, 2]))).toEqual([3, 2]);
    expect(Events.end(ev("C4", [1, 3], [0, 1]))).toEqual([1, 3]);
    expect(Events.end({ start: [0, 1], duration: [-1, 1] })).toBe(null);
    expect(Events.end(null as never)).toBe(null);
  });

  test("sort keeps the order of events that start together", () => {
    const events = [
      ev("E4", [1, 1], [1, 1]),
      ev("C4", [0, 1], [1, 1]),
      ev("G4", [1, 1], [1, 1]),
    ];
    expect(values(Events.sort(events))).toEqual(["C4", "E4", "G4"]);
    expect(values(events)).toEqual(["E4", "C4", "G4"]);
    expect(Events.sort(null as never)).toEqual([]);
  });

  test("invalid events are left out", () => {
    const events = [
      ev("C4", [0, 1], [1, 1]),
      { value: "x", start: "nope", duration: [1, 1] },
      { value: "y", start: [1, 1], duration: [-1, 1] },
      null,
    ] as never[];
    expect(values(Events.sort(events))).toEqual(["C4"]);
  });

  describe("inRange", () => {
    const events = [
      ev("C4", [0, 1], [2, 1]),
      ev("E4", [2, 1], [2, 1]),
      ev("G4", [4, 1], [0, 1], { grace: true }),
      ev("A4", [4, 1], [1, 1]),
    ];
    test("takes what starts in [start, end)", () => {
      expect(values(Events.inRange(events, 0, 2))).toEqual(["C4"]);
      expect(values(Events.inRange(events, 1, 4))).toEqual(["E4"]);
      expect(values(Events.inRange(events, [0, 1], "4"))).toEqual(["C4", "E4"]);
    });
    test("ranges next to each other never share an event", () => {
      const a = Events.inRange(events, 0, 2);
      const b = Events.inRange(events, 2, 4);
      const c = Events.inRange(events, 4, 8);
      expect([...a, ...b, ...c]).toEqual(events);
    });
    test("a grace note is found by its start", () => {
      expect(values(Events.inRange(events, 4, 5))).toEqual(["G4", "A4"]);
    });
    test("invalid positions", () => {
      expect(Events.inRange(events, "x", 2)).toEqual([]);
      expect(Events.inRange(events, 0, null as never)).toEqual([]);
    });
  });

  describe("soundingAt", () => {
    const events = [
      ev("C4", [0, 1], [2, 1]),
      ev("E4", [1, 1], [2, 1]),
      ev("G4", [3, 1], [0, 1]),
    ];
    test("start <= position < end", () => {
      expect(values(Events.soundingAt(events, [3, 2]))).toEqual(["C4", "E4"]);
      expect(values(Events.soundingAt(events, 2))).toEqual(["E4"]);
      expect(values(Events.soundingAt(events, 0))).toEqual(["C4"]);
    });
    test("a grace note never sounds", () => {
      expect(values(Events.soundingAt(events, 3))).toEqual([]);
    });
    test("invalid position", () => {
      expect(Events.soundingAt(events, "x")).toEqual([]);
    });
  });

  describe("shift", () => {
    test("moves the starts and keeps the other fields", () => {
      expect(
        Events.shift([ev("C4", [0, 1], [1, 1], { voice: 1 })], [3, 2]),
      ).toEqual([ev("C4", [3, 2], [1, 1], { voice: 1 })]);
    });
    test("exact round trip", () => {
      const events = [ev("C4", [1, 3], [1, 3]), ev("D4", [2, 3], [1, 3])];
      expect(Events.shift(Events.shift(events, "5/7"), "-5/7")).toEqual(events);
    });
    test("numbers and strings as input, fractions as output", () => {
      expect(Events.shift([ev("C4", [0, 1], [1, 1])], 1.5)[0].start).toEqual([
        3, 2,
      ]);
      expect(Events.shift([ev("C4", [0, 1], [1, 1])], "x")).toEqual([]);
    });
  });

  describe("slice", () => {
    const events = [
      ev("C4", [0, 1], [4, 1]),
      ev("E4", [4, 1], [4, 1]),
      ev("G4", [6, 1], [1, 1]),
    ];
    test("from 0, cut at the end", () => {
      expect(Events.slice(events, 4, 6)).toEqual([ev("E4", [0, 1], [2, 1])]);
      expect(Events.slice(events, 4, 8)).toEqual([
        ev("E4", [0, 1], [4, 1]),
        ev("G4", [2, 1], [1, 1]),
      ]);
    });
    test("an event that started before isn't in the slice", () => {
      expect(values(Events.slice(events, 2, 5))).toEqual(["E4"]);
    });
    test("slices next to each other, shifted back and merged, are the events", () => {
      const cut = [0, 4, 8].map((s) =>
        Events.shift(Events.slice(events, s, s + 4), s),
      );
      expect(Events.merge(...cut)).toEqual(events);
    });
  });

  describe("sustain", () => {
    const note = (value: number, start: number, duration: number) => ({
      value,
      start: Time.fraction(start) as [number, number],
      duration: Time.fraction(duration) as [number, number],
    });
    const pedal = (start: number, duration: number) => ({
      start: Time.fraction(start) as [number, number],
      duration: Time.fraction(duration) as [number, number],
    });
    const durations = (events: { duration: [number, number] }[]) =>
      events.map((e) => e.duration[0] / e.duration[1]);

    test("held until the pedal is up", () => {
      expect(
        Events.sustain(
          [note(48, 0, 0.5), note(55, 1, 0.5), note(48, 3, 1)],
          [pedal(0, 4)],
        ),
      ).toEqual([
        { ...note(48, 0, 3), keyDuration: [1, 2] },
        { ...note(55, 1, 3), keyDuration: [1, 2] },
        note(48, 3, 1),
      ]);
    });

    test("a grace note stays silent and leaves the held note sounding", () => {
      const grace = { ...note(60, 2, 0), grace: true };
      const held = Events.sustain([note(60, 0, 1), grace], [pedal(0, 4)]);
      expect(held).toEqual([{ ...note(60, 0, 4), keyDuration: [1, 1] }, grace]);
    });

    test("until the same value starts again", () => {
      const held = Events.sustain(
        [note(60, 0, 1), note(60, 2, 1), note(60, 2.5, 0.25)],
        [pedal(0, 8)],
      );
      // the second 60 is released after the third starts: not shortened
      expect(durations(held)).toEqual([2, 1, 5.5]);
    });

    test("released at the pedal's edges: held where it goes down, not where it goes up", () => {
      expect(
        durations(
          Events.sustain(
            [note(60, 0, 1), note(62, 1, 1), note(64, 0, 0.5)],
            [pedal(1, 1)],
          ),
        ),
      ).toEqual([2, 1, 0.5]);
    });

    test("never shortened; released with the pedal up, unchanged", () => {
      const events = [note(60, 0, 4), note(60, 1, 1), note(62, 6, 1)];
      const held = Events.sustain(events, [pedal(0, 3)]);
      // 60 at 0 is released at 4, with the pedal up; 60 at 1 is released at
      // 2, with the pedal down, and nothing of its value starts after it
      expect(durations(held)).toEqual([4, 2, 1]);
      expect(held[0]).toEqual(events[0]);
      expect(held[0]).not.toBe(events[0]);
    });

    test("pedal spans that touch or overlap are one", () => {
      expect(
        durations(
          Events.sustain(
            [note(60, 0, 1), note(62, 0, 5)],
            [pedal(4, 2), pedal(0, 2), pedal(2, 1), pedal(2.5, 1)],
          ),
        ),
      ).toEqual([3.5, 6]);
    });

    test("other fields kept, invalid events left out, no pedal", () => {
      const events = [
        { ...note(60, 0, 1), velocity: 80, channel: 0 },
        { value: 62, start: [1, 1], duration: [-1, 1] },
        null,
      ] as never[];
      expect(Events.sustain(events, [pedal(0, 4)])).toEqual([
        {
          ...note(60, 0, 4),
          velocity: 80,
          channel: 0,
          keyDuration: [1, 1],
        },
      ]);
      expect(Events.sustain(events, [])).toEqual([
        { ...note(60, 0, 1), velocity: 80, channel: 0 },
      ]);
      expect(Events.sustain(events, null as never)).toHaveLength(1);
      expect(Events.sustain(null as never, [pedal(0, 4)])).toEqual([]);
    });
  });

  describe("merge", () => {
    test("sorted by start; ties keep the order of the lists", () => {
      const melody = [ev("E4", [0, 1], [2, 1])];
      const bass = [ev("C3", [0, 1], [1, 1]), ev("G2", [1, 1], [1, 1])];
      expect(values(Events.merge(melody, bass))).toEqual(["E4", "C3", "G2"]);
      expect(values(Events.merge(bass, melody))).toEqual(["C3", "E4", "G2"]);
      expect(Events.merge()).toEqual([]);
      expect(Events.merge(null as never, melody)).toEqual(melody);
    });
  });

  describe("mergeTies", () => {
    test("joins a chain into one event with the first segment's fields", () => {
      expect(
        Events.mergeTies([
          ev("C4", [3, 1], [1, 1], { tie: "start", staff: 1 }),
          ev("C4", [4, 1], [4, 1], { tie: "continue" }),
          ev("C4", [8, 1], [1, 2], { tie: "stop" }),
          ev("D4", [17, 2], [1, 2]),
        ]),
      ).toEqual([
        ev("C4", [3, 1], [11, 2], { staff: 1 }),
        ev("D4", [17, 2], [1, 2]),
      ]);
    });
    test("a tie with no partner is kept as written", () => {
      // another pitch after it
      const other = [
        ev("C4", [0, 1], [2, 1], { tie: "start" }),
        ev("D4", [2, 1], [2, 1]),
      ];
      expect(Events.mergeTies(other)).toEqual(other);
      // a gap
      const gap = [
        ev("C4", [0, 1], [1, 1], { tie: "start" }),
        ev("C4", [2, 1], [1, 1], { tie: "stop" }),
      ];
      expect(Events.mergeTies(gap)).toEqual(gap);
      // the end of a chain with no partner stays open
      expect(
        Events.mergeTies([
          ev("C4", [0, 1], [1, 1], { tie: "start" }),
          ev("C4", [1, 1], [1, 1], { tie: "continue" }),
        ]),
      ).toEqual([ev("C4", [0, 1], [2, 1], { tie: "start" })]);
    });
    test("chords: each pitch joins its own segment", () => {
      expect(
        Events.mergeTies([
          ev("C4", [0, 1], [2, 1], { tie: "start" }),
          ev("E4", [0, 1], [2, 1], { tie: "start" }),
          ev("E4", [2, 1], [1, 1], { tie: "stop" }),
          ev("C4", [2, 1], [1, 1], { tie: "stop" }),
          ev("G4", [2, 1], [1, 1]),
        ]),
      ).toEqual([
        ev("C4", [0, 1], [3, 1]),
        ev("E4", [0, 1], [3, 1]),
        ev("G4", [2, 1], [1, 1]),
      ]);
    });
    test("events without ties are untouched", () => {
      const events = [ev("C4", [0, 1], [1, 1]), ev("C4", [1, 1], [1, 1])];
      expect(Events.mergeTies(events)).toEqual(events);
    });
  });

  describe("byChord", () => {
    const chords = Chart.chords(Chart.parse("| Dm7 G7 | Cmaj7 |"));
    const melody = [
      ev("F4", [0, 1], [1, 1]),
      ev("A4", [1, 1], [3, 2]),
      ev("B4", [5, 2], [1, 2]),
      ev("E4", [4, 1], [4, 1]),
    ];
    test("one span per chord, with its fields and its events", () => {
      const spans = Events.byChord(melody, chords);
      expect(spans.map((s) => [s.value, s.bar, s.start, s.duration])).toEqual([
        ["Dm7", 0, [0, 1], [2, 1]],
        ["G7", 0, [2, 1], [2, 1]],
        ["Cmaj7", 1, [4, 1], [4, 1]],
      ]);
      expect(
        spans.map((s) => s.events.map((e) => [e.value, e.at, e.start])),
      ).toEqual([
        [
          ["F4", [0, 1], [0, 1]],
          ["A4", [1, 1], [1, 1]],
        ],
        [["B4", [1, 2], [5, 2]]],
        [["E4", [0, 1], [4, 1]]],
      ]);
    });
    test("every event that starts under a chord is in exactly one span", () => {
      const spans = Events.byChord(melody, chords);
      expect(Events.sort(spans.flatMap((s) => s.events))).toHaveLength(4);
    });
    test("events before the first chord or after the last are left out", () => {
      const spans = Events.byChord(
        [ev("C4", [-1, 1], [1, 1]), ev("C4", [8, 1], [1, 1])],
        chords,
      );
      expect(spans.flatMap((s) => s.events)).toEqual([]);
    });
    test("empty input", () => {
      expect(Events.byChord(melody, [])).toEqual([]);
      expect(Events.byChord([], chords).map((s) => s.events)).toEqual([
        [],
        [],
        [],
      ]);
    });
  });

  describe("unroll", () => {
    test("a repeat", () => {
      const chart = Chart.parse("|: C | G :|");
      const melody = [ev("E4", [0, 1], [4, 1]), ev("D4", [4, 1], [4, 1])];
      expect(
        Events.unroll(melody, chart).map((e) => [e.value, e.start, e.bar]),
      ).toEqual([
        ["E4", [0, 1], 0],
        ["D4", [4, 1], 1],
        ["E4", [8, 1], 2],
        ["D4", [12, 1], 3],
      ]);
    });

    test("endings, and the other fields kept", () => {
      // written: | C | F |1 G :|2 C ||
      const chart = Chart.parse("|: C | F |1 G :|2 C ||");
      const melody = [
        ev("C4", [0, 1], [4, 1], { voice: 1 }),
        ev("A4", [4, 1], [4, 1]),
        ev("B4", [8, 1], [4, 1]),
        ev("C5", [12, 1], [4, 1]),
      ];
      expect(
        Events.unroll(melody, chart).map((e) => [e.value, e.start]),
      ).toEqual([
        ["C4", [0, 1]],
        ["A4", [4, 1]],
        ["B4", [8, 1]],
        ["C4", [12, 1]],
        ["A4", [16, 1]],
        ["C5", [20, 1]],
      ]);
      expect(Events.unroll(melody, chart)[3].voice).toBe(1);
    });

    test("an event that lasts past its bar keeps its duration", () => {
      const chart = Chart.parse("| C | G |");
      expect(
        Events.unroll([ev("C4", [3, 1], [2, 1], { tie: "start" })], chart),
      ).toEqual([ev("C4", [3, 1], [2, 1], { tie: "start", bar: 0 })]);
    });

    test("meters: the written bars one after another", () => {
      const chart = Chart.parse("| 3/4 C | 2/4 G | 4/4 C |");
      const melody = [
        ev("E4", [0, 1], [3, 1]),
        ev("D4", [3, 1], [2, 1]),
        ev("C4", [5, 1], [4, 1]),
        ev("X", [9, 1], [1, 1]),
      ];
      expect(
        Events.unroll(melody, chart).map((e) => [e.value, e.start, e.bar]),
      ).toEqual([
        ["E4", [0, 1], 0],
        ["D4", [3, 1], 1],
        ["C4", [5, 1], 2],
      ]);
    });

    test("choruses and the played chords line up", () => {
      const chart = Chart.parse("| Dm7 G7 | Cmaj7 |");
      const melody = [ev("F4", [0, 1], [2, 1]), ev("E4", [4, 1], [4, 1])];
      const played = Events.unroll(melody, chart, { choruses: 2 });
      const chords = Chart.chords(chart, { choruses: 2 });
      expect(
        Events.byChord(played, chords).map((s) => [s.value, values(s.events)]),
      ).toEqual([
        ["Dm7", ["F4"]],
        ["G7", []],
        ["Cmaj7", ["E4"]],
        ["Dm7", ["F4"]],
        ["G7", []],
        ["Cmaj7", ["E4"]],
      ]);
    });

    test("empty or unplayable", () => {
      expect(
        Events.unroll([ev("C4", [0, 1], [1, 1])], Chart.parse("")),
      ).toEqual([]);
      expect(Events.unroll([], Chart.parse("| C |"))).toEqual([]);
      expect(Events.unroll([ev("C4", [0, 1], [1, 1])], null as never)).toEqual(
        [],
      );
    });
  });
});
