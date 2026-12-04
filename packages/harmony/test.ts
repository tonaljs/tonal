import { type Chart, parse as parseChart } from "@tonaljs/chart";
import { describe, expect, test } from "vitest";
import { respellKeys } from "./fifths";
import * as Harmony from "./index";

type Ev = { value: string | number; start: number; duration: number };

// block chords: each chord's notes, `beats` quarters long, one after another
const blocks = (chords: [(string | number)[], number][]): Ev[] => {
  const out: Ev[] = [];
  let start = 0;
  for (const [notes, beats] of chords) {
    for (const value of notes) out.push({ value, start, duration: beats });
    start += beats;
  }
  return out;
};
const values = (spans: { value: string }[]) => spans.map((s) => s.value);

describe("Harmony.match", () => {
  test("names the chord of its notes", () => {
    expect(Harmony.match(["C4", "E4", "G4", "Bb4"])[0]).toEqual({
      name: "C7",
      tonic: "C",
      type: "dominant seventh",
      score: expect.any(Number),
    });
    expect(Harmony.match(["E3", "B3", "D4", "G4"])[0].name).toBe("Em7");
    expect(Harmony.match([60, 64, 67])[0].name).toBe("C");
  });

  test("a tension over the root: the chord, not the upper structure", () => {
    const names = values(
      Harmony.match(["C3", "E4", "G4", "Bb4", "D5"]).map((c) => ({
        value: c.name,
      })),
    );
    expect(names[0]).toBe("C7");
    expect(names.indexOf("C7")).toBeLessThan(names.indexOf("Em7b5"));
  });

  test("a rootless voicing over the root in the bass", () => {
    expect(Harmony.match(["C2", "E3", "Bb3", "D4", "A4"])[0].name).toBe("C7");
    expect(
      Harmony.match(["E3", "Bb3", "D4", "A4"], { bass: "C" })[0].name,
    ).toBe("C7");
  });

  test("weights and durations change the winner", () => {
    const notes = (a: number) => [
      { value: "A3", weight: a },
      { value: "C4", weight: 1 },
      { value: "E4", weight: 1 },
      { value: "G4", weight: 1 },
    ];
    expect(Harmony.match(notes(1), { vocabulary: "triads" })[0].name).toBe(
      "Am",
    );
    expect(Harmony.match(notes(0), { vocabulary: "triads" })[0].name).toBe("C");
    const durations = [
      { value: "A3", duration: [1, 8] as [number, number] },
      { value: "C4", duration: 4 },
      { value: "E4", duration: 4 },
      { value: "G4", duration: 4 },
    ];
    expect(
      Harmony.match(durations, { vocabulary: "triads", bass: "C" })[0].name,
    ).toBe("C");
  });

  test("spelling, slash chords and limit", () => {
    expect(Harmony.match(["A#3", "D4", "F4"])[0].name).toBe("A#");
    expect(Harmony.match([70, 74, 77])[0].name).toBe("Bb");
    expect(
      Harmony.match(["G2", "C4", "E4", "G4"], { slash: true, limit: 1 })[0]
        .name,
    ).toBe("C/G");
    expect(Harmony.match(["C4", "E4", "G4"], { limit: 3 })).toHaveLength(3);
    expect(Harmony.match(["C4", "E4", "G4"])).toHaveLength(12 * 9);
    expect(
      Harmony.match(["C4", "E4", "G4"], { vocabulary: ["maj7", "m7"] }),
    ).toHaveLength(24);
  });

  test("nothing to match, or an option that isn't valid", () => {
    expect(Harmony.match([])).toEqual([]);
    expect(Harmony.match(["x", 200, 60.5])).toEqual([]);
    expect(Harmony.match(["C4"], { vocabulary: ["nope"] })).toEqual([]);
    expect(Harmony.match(["C4"], { vocabulary: "nope" as never })).toEqual([]);
    expect(Harmony.match(["C4"], { weights: { outside: -1 } })).toEqual([]);
    expect(Harmony.match(["C4"], { bass: "x" })).toEqual([]);
    expect(Harmony.match(null as never)).toEqual([]);
  });
});

describe("Harmony.analyze", () => {
  const iiVI = blocks([
    [["D3", "F4", "A4", "C5"], 4],
    [["G2", "F4", "B4", "D5"], 4],
    [["C3", "E4", "G4", "B4"], 8],
  ]);

  test("ii–V–I as block chords", () => {
    expect(Harmony.analyze(iiVI, { meter: "4/4" })).toEqual({
      chords: [
        { value: "Dm7", start: [0, 1], duration: [4, 1] },
        { value: "G7", start: [4, 1], duration: [4, 1] },
        { value: "Cmaj7", start: [8, 1], duration: [8, 1] },
      ],
      keys: [{ value: "C major", start: [0, 1], duration: [16, 1] }],
    });
    // the same with MIDI numbers and fractions, and 4/4 by default
    const midi = [
      [50, 65, 69, 72],
      [43, 65, 71, 74],
      [48, 64, 67, 71],
    ].flatMap((chord, i) =>
      chord.map((value) => ({
        value,
        start: [4 * i, 1] as [number, number],
        duration: "4",
      })),
    );
    expect(values(Harmony.analyze(midi).chords)).toEqual([
      "Dm7",
      "G7",
      "Cmaj7",
    ]);
  });

  test("passing notes on weak eighths don't make chords", () => {
    // C major in the left hand, an eighth-note melody with passing tones
    const melody = ["C5", "D5", "E5", "F5", "G5", "F5", "E5", "D5"].map(
      (value, i) => ({
        value,
        start: i / 2,
        duration: 0.5,
      }),
    );
    const bass = [
      { value: "C3", start: 0, duration: 4 },
      { value: "G3", start: 0, duration: 4 },
    ];
    const { chords } = Harmony.analyze([...bass, ...melody]);
    expect(values(chords)).toEqual(["C"]);
  });

  test("rootless voicings over the roots in the bass", () => {
    // Dm7 G7 Cmaj7 voiced without roots (3 5 7 9, 7 9 3 13, 3 5 7 9)
    const piano = blocks([
      [["F3", "A3", "C4", "E4"], 4],
      [["F3", "A3", "B3", "E4"], 4],
      [["E3", "G3", "B3", "D4"], 8],
    ]);
    const bass = blocks([
      [["D2"], 4],
      [["G2"], 4],
      [["C2"], 8],
    ]);
    const { chords, keys } = Harmony.analyze([...piano, ...bass]);
    expect(values(chords)).toEqual(["Dm7", "G7", "Cmaj7"]);
    expect(values(keys)).toEqual(["C major"]);
    // without the bass, the voicings are other chords
    expect(values(Harmony.analyze(piano).chords)).toEqual(["Fmaj7", "Em7"]);
  });

  // A known limit (see the README): each beat is decided on its own notes, so
  // a walking bass on chord tones other than the root changes the chord. When
  // this test starts passing, turn it into a plain test.
  test.fails("rootless voicings over a walking bass", () => {
    const piano = blocks([
      [["F3", "A3", "C4", "E4"], 4],
      [["F3", "A3", "B3", "E4"], 4],
      [["E3", "G3", "B3", "D4"], 8],
    ]);
    const walk = ["D2", "F2", "A2", "C3", "G2", "B2", "D3", "F2"];
    const bass = [...walk, "C2", "E2", "G2", "B2", "C2", "E2", "G2", "B2"].map(
      (value, i) => ({ value, start: i, duration: 1 }),
    );
    const { chords } = Harmony.analyze([...piano, ...bass]);
    expect(values(chords)).toEqual(["Dm7", "G7", "Cmaj7"]);
  });

  test("a modulation, C major to G major", () => {
    const events = blocks([
      [["C3", "E4", "G4"], 4],
      [["F3", "A4", "C5"], 4],
      [["G2", "F4", "B4", "D5"], 4],
      [["C3", "E4", "G4"], 4],
      [["D3", "F4", "A4"], 4],
      [["G2", "F4", "B4", "D5"], 4],
      [["C3", "E4", "G4"], 4],
      [["D3", "F#4", "A4", "C5"], 4],
      [["G2", "B3", "D4", "G4"], 4],
      [["A2", "C4", "E4"], 2],
      [["D3", "F#4", "A4", "C5"], 2],
      [["G2", "B3", "D4", "G4"], 4],
      [["C3", "E4", "G4"], 2],
      [["D3", "F#4", "A4", "C5"], 2],
      [["G2", "B3", "D4", "G4"], 8],
    ]);
    const { chords, keys } = Harmony.analyze(events);
    expect(keys).toEqual([
      { value: "C major", start: [0, 1], duration: [28, 1] },
      { value: "G major", start: [28, 1], duration: [28, 1] },
    ]);
    expect(values(chords)).toEqual(
      "C F G7 C Dm G7 C D7 G Am D7 G C D7 G".split(" "),
    );
  });

  test("6/8: a frame an eighth, changes on the dotted quarter", () => {
    const events = blocks([
      [["C3", "E4", "G4"], 1.5],
      [["G2", "D4", "B4"], 1.5],
      [["C3", "E4", "G4"], 3],
    ]);
    const { chords } = Harmony.analyze(events, { meter: "6/8" });
    expect(chords).toEqual([
      { value: "C", start: [0, 1], duration: [3, 2] },
      { value: "G", start: [3, 2], duration: [3, 2] },
      { value: "C", start: [3, 1], duration: [3, 1] },
    ]);
  });

  test("bars, a chart and a pickup", () => {
    // a pickup of one beat, then bars of 4/4
    const events = blocks([
      [["G2", "B3", "D4", "F4"], 1],
      [["C3", "E4", "G4"], 4],
      [["F2", "A3", "C4"], 4],
    ]);
    const bars = [
      { start: 0, meter: "4/4" },
      { start: 1, meter: "4/4" },
      { start: 5, meter: "4/4" },
    ];
    const chart: Chart = {
      empty: false,
      bars: [
        { meter: "1/4", chords: [] },
        { meter: "4/4", chords: [] },
        { meter: "4/4", chords: [] },
      ],
      problems: [],
    };
    const withBars = Harmony.analyze(events, { bars });
    expect(values(withBars.chords)).toEqual(["G7", "C", "F"]);
    expect(Harmony.analyze(events, { chart })).toEqual(withBars);
  });

  test("bars off the grid of 1/1024: the nearest fraction", () => {
    const notes = blocks([
      [["C3", "E4", "G4"], 4],
      [["G2", "D4", "F4", "B4"], 4],
    ]);
    const bars = (start: number | [number, number]) => [
      { start: 0, meter: "4/4" },
      { start, meter: "4/4" },
    ];
    const exact = Harmony.analyze(notes, { bars: bars([32, 3]) });
    expect(values(exact.chords)).toEqual(["C", "G7"]);
    // a float after a triplet, as a score reader gives it
    expect(Harmony.analyze(notes, { bars: bars(32 / 3) })).toEqual(exact);
    // in fifths and sevenths too; anything else rounded to 1/1024
    expect(
      values(Harmony.analyze(notes, { bars: bars(17 / 5) }).chords),
    ).toEqual(values(Harmony.analyze(notes, { bars: bars([17, 5]) }).chords));
    expect(Harmony.analyze(notes, { bars: bars(Math.PI) }).chords.length).toBe(
      2,
    );
    // not a number
    expect(Harmony.analyze(notes, { bars: bars(NaN) })).toEqual({
      chords: [],
      keys: [],
    });
  });

  test("a fixed key", () => {
    const { keys } = Harmony.analyze(iiVI, { key: "F major" });
    expect(keys).toEqual([
      { value: "F major", start: [0, 1], duration: [16, 1] },
    ]);
    expect(values(Harmony.analyze(iiVI, { key: "Eb minor" }).keys)).toEqual([
      "Eb minor",
    ]);
  });

  test("triads only", () => {
    expect(
      values(Harmony.analyze(iiVI, { vocabulary: "triads" }).chords),
    ).toEqual(["Dm", "G", "C"]);
  });

  test("borrowed chords stay in the key once it is heard", () => {
    const events = blocks([
      [["C3", "E4", "G4"], 4],
      [["F2", "A4", "C5"], 4],
      [["G2", "F4", "B4", "D5"], 4],
      [["C3", "E4", "G4"], 8],
      [["Eb3", "G4", "Bb4"], 4],
      [["Ab2", "C4", "Eb4"], 4],
      [["G2", "F4", "B4", "D5"], 4],
      [["C3", "E4", "G4"], 8],
    ]);
    const { chords, keys } = Harmony.analyze(events);
    expect(values(chords)).toEqual([
      "C",
      "F",
      "G7",
      "C",
      "Eb",
      "Ab",
      "G7",
      "C",
    ]);
    expect(values(keys)).toEqual(["C major"]);
  });

  // A known limit (see the README): the first key is chosen from the first
  // chords, and C, Eb and Ab are all diatonic in Ab major.
  test.fails("borrowed chords at the start", () => {
    const events = blocks([
      [["C3", "E4", "G4"], 4],
      [["Eb3", "G4", "Bb4"], 4],
      [["Ab2", "C4", "Eb4"], 4],
      [["G2", "F4", "B4", "D5"], 4],
      [["C3", "E4", "G4"], 8],
    ]);
    expect(values(Harmony.analyze(events).keys)).toEqual(["C major"]);
  });

  test("roots spelled in the key", () => {
    // F major: C7 F Bb7 (IV7) F
    const inF = blocks([
      [["F2", "A3", "C4", "F4"], 4],
      [["Bb2", "D4", "F4", "Ab4"], 4],
      [["C3", "E4", "G4", "Bb4"], 4],
      [["F2", "A3", "C4", "F4"], 8],
    ]);
    const f = Harmony.analyze(inF);
    expect(values(f.keys)).toEqual(["F major"]);
    expect(values(f.chords)).toEqual(["F", "Bb7", "C7", "F"]);
    // C major: applied chords from their targets
    const inC = blocks([
      [["C3", "E4", "G4"], 4],
      [["A2", "C#4", "E4", "G4"], 4],
      [["D3", "F4", "A4"], 4],
      [["F#2", "A3", "C4", "Eb4"], 4],
      [["G2", "B3", "D4", "F4"], 4],
      [["C3", "E4", "G4"], 8],
    ]);
    const c = Harmony.analyze(inC);
    expect(values(c.keys)).toEqual(["C major"]);
    expect(values(c.chords)).toEqual(["C", "A7", "Dm", "F#dim7", "G7", "C"]);
  });

  test("rests: from the first note to the end of the last one's beat", () => {
    const events = [
      { value: "C4", start: 2, duration: 1 },
      { value: "E4", start: 2, duration: 1 },
      { value: "G3", start: 2, duration: [5, 2] as [number, number] },
    ];
    expect(Harmony.analyze(events).chords).toEqual([
      { value: "C", start: [2, 1], duration: [3, 1] },
    ]);
  });

  test("the same input gives the same output", () => {
    const a = Harmony.analyze(iiVI, { frames: "half" });
    expect(Harmony.analyze(iiVI, { frames: "half" })).toEqual(a);
    expect(values(a.chords)).toEqual(["Dm7", "G7", "Cmaj7"]);
  });

  test("nothing to analyze, or an option that isn't valid", () => {
    const empty = { chords: [], keys: [] };
    expect(Harmony.analyze([])).toEqual(empty);
    expect(Harmony.analyze([{ value: "x", start: 0, duration: 1 }])).toEqual(
      empty,
    );
    expect(Harmony.analyze([{ value: "C4", start: 0, duration: 0 }])).toEqual(
      empty,
    );
    expect(Harmony.analyze(iiVI, { meter: "nope" })).toEqual(empty);
    expect(Harmony.analyze(iiVI, { key: "H major" })).toEqual(empty);
    expect(Harmony.analyze(iiVI, { key: "C4 major" })).toEqual(empty);
    expect(Harmony.analyze(iiVI, { frames: "bar" as never })).toEqual(empty);
    expect(Harmony.analyze(iiVI, { vocabulary: [] })).toEqual(empty);
    expect(Harmony.analyze(iiVI, { weights: { outside: 2 } })).toEqual(empty);
    expect(Harmony.analyze(iiVI, { bars: [] })).toEqual(empty);
    expect(
      Harmony.analyze(iiVI, { chart: { empty: true, bars: [], problems: [] } }),
    ).toEqual(empty);
    expect(Harmony.analyze(null as never)).toEqual(empty);
    // more than 100,000 frames
    expect(
      Harmony.analyze([{ value: "C4", start: 0, duration: 400_004 }]),
    ).toEqual(empty);
  });

  test("a 300-bar piece in well under a second", () => {
    const one = blocks([
      [["D3", "F4", "A4", "C5"], 4],
      [["G2", "F4", "B4", "D5"], 4],
      [["C3", "E4", "G4", "B4"], 4],
      [["A2", "C#4", "E4", "G4"], 4],
    ]);
    const events = Array.from({ length: 75 }, (_, i) =>
      one.map((e) => ({ ...e, start: e.start + 16 * i })),
    ).flat();
    Harmony.analyze(events);
    const t0 = performance.now();
    const { chords } = Harmony.analyze(events);
    const ms = performance.now() - t0;
    expect(chords).toHaveLength(300);
    expect(ms).toBeLessThan(500);
  });
});

describe("keys spelled as a whole", () => {
  const key = (name: string, duration: number) => ({
    tonic: { Db: -5, Gb: -6, "F#": 6, B: 5, C: 0, "C#": 7 }[
      name.split(" ")[0]
    ]!,
    minor: name.endsWith("minor"),
    duration,
  });
  test("a short key stays near the keys around it", () => {
    // Db major with a short tonicization of F# (Gb) major
    expect(
      respellKeys([
        key("Db major", 64),
        key("F# major", 8),
        key("Db major", 32),
      ]),
    ).toEqual([-5, -6, -5]);
    // a long key takes the fewer accidentals: C# major is Db
    expect(respellKeys([key("C# major", 64)])).toEqual([-5]);
    // a tie (six sharps or six flats) goes to flats
    expect(respellKeys([key("F# major", 64)])).toEqual([-6]);
    expect(respellKeys([])).toEqual([]);
  });

  test("Harmony.analyze: a piece in flats keeps its flats", () => {
    const db = [49, 61, 65, 68];
    const gb = [54, 61, 66, 70];
    const ab7 = [56, 60, 63, 66];
    const db7 = [49, 59, 65, 68];
    const cb = [47, 63, 66, 71];
    const piece = blocks(
      [db, gb, ab7, db, db, gb, ab7, db, db7, gb, cb, db7, gb, ab7, db].map(
        (c) => [c, 4] as [number[], number],
      ),
    );
    const { keys, chords } = Harmony.analyze(piece);
    expect(values(keys)).toEqual(["Gb major"]);
    expect(values(chords).join(" ")).toEqual(
      "Db Gb Ab7 Db Gb Ab7 Db Db7 Gb Cb Db7 Gb Ab7 Db",
    );
  });
});

describe("Harmony.spell", () => {
  // a line: each note a quarter `step` long, one after another
  const line = (midis: number[], step = 1) =>
    midis.map((value, i) => ({ value, start: i * step, duration: step }));
  const spelled = (events: { value: unknown }[]) =>
    events.map((e) => e.value).join(" ");

  test("the examples", () => {
    const notes = line([60, 62, 64, 66, 67, 68, 69]);
    expect(spelled(Harmony.spell(notes))).toEqual("C4 D4 E4 F#4 G4 G#4 A4");
    expect(spelled(Harmony.spell(notes, { key: "Eb major" }))).toEqual(
      "C4 D4 E4 F#4 G4 Ab4 A4",
    );
  });

  test("a chromatic scale: raised going up, the key's window going down", () => {
    const up = line([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72], 0.5);
    expect(spelled(Harmony.spell(up, { key: "C major" }))).toEqual(
      "C4 C#4 D4 D#4 E4 F4 F#4 G4 G#4 A4 A#4 B4 C5",
    );
    const down = line(
      [72, 71, 70, 69, 68, 67, 66, 65, 64, 63, 62, 61, 60],
      0.5,
    );
    expect(spelled(Harmony.spell(down, { key: "C major" }))).toEqual(
      "C5 B4 Bb4 A4 Ab4 G4 F#4 F4 E4 Eb4 D4 C#4 C4",
    );
  });

  test("the next note of the line: within a whole tone, up to 2 quarters after", () => {
    // G# to A an octave away isn't its line: the window (Ab)
    expect(spelled(Harmony.spell(line([68, 81]), { key: "C major" }))).toEqual(
      "Ab4 A5",
    );
    // a rest of more than 2 quarters breaks the line
    const far = [
      { value: 68, start: 0, duration: 1 },
      { value: 69, start: 4, duration: 1 },
    ];
    expect(spelled(Harmony.spell(far, { key: "C major" }))).toEqual("Ab4 A4");
    // in a chord, the nearest pitch of the next onset
    const voices = [
      { value: 55, start: 0, duration: 1 },
      { value: 68, start: 0, duration: 1 },
      { value: 53, start: 1, duration: 1 },
      { value: 69, start: 1, duration: 1 },
    ];
    expect(spelled(Harmony.spell(voices, { key: "C major" }))).toEqual(
      "G3 G#4 F3 A4",
    );
  });

  test("chords: a note outside the key takes the chord's spelling", () => {
    // E7 in C major: G#, though it doesn't go up to A
    const notes = line([64, 68, 71, 74, 72], 1);
    const chords = [
      { value: "E7", start: 0, duration: 4 },
      { value: "C", start: 4, duration: 4 },
    ];
    expect(spelled(Harmony.spell(notes, { key: "C major" }))).toEqual(
      "E4 Ab4 B4 D5 C5",
    );
    expect(spelled(Harmony.spell(notes, { key: "C major", chords }))).toEqual(
      "E4 G#4 B4 D5 C5",
    );
    // a chart: its chords, and its main key
    const chart = parseChart("| Cmaj7 | E7 | Am7 | Dm7 G7 | Cmaj7 |");
    const melody = line([64, 67, 71, 68, 69, 72, 74, 71, 72], 2);
    expect(spelled(Harmony.spell(melody, { chart }))).toEqual(
      "E4 G4 B4 G#4 A4 C5 D5 B4 C5",
    );
  });

  test("keys over time: each from its start, the first before it", () => {
    const notes = line([61, 61, 61]);
    const keys = [
      { value: "A major", start: 1 },
      { value: "Ab major", start: 2 },
    ];
    expect(spelled(Harmony.spell(notes, { keys }))).toEqual("C#4 C#4 Db4");
    // a key that isn't valid is left out
    expect(
      spelled(
        Harmony.spell(notes, { keys: [{ value: "X", start: 0 }, ...keys] }),
      ),
    ).toEqual("C#4 C#4 Db4");
    // `key` wins
    expect(spelled(Harmony.spell(notes, { key: "Ab", keys }))).toEqual(
      "Db4 Db4 Db4",
    );
  });

  test("events: other fields kept, order kept, names spelled again", () => {
    const events = [
      { value: "C#4", start: 1, duration: 1, velocity: 90 },
      { value: 60, start: 0, duration: 1, velocity: 80 },
      { value: "N.C.", start: 0, duration: 4 },
      { value: "G#", start: 2, duration: 1 },
      { value: 63.4, start: 3, duration: 0 },
    ];
    expect(Harmony.spell(events, { key: "Ab major" })).toEqual([
      { value: "Db4", start: 1, duration: 1, velocity: 90 },
      { value: "C4", start: 0, duration: 1, velocity: 80 },
      { value: "N.C.", start: 0, duration: 4 },
      { value: "Ab", start: 2, duration: 1 },
      { value: "Eb4", start: 3, duration: 0 },
    ]);
  });

  test("fractions and grace notes", () => {
    const events = [
      { value: 68, start: [0, 1], duration: [0, 1] },
      { value: 69, start: [1, 3], duration: [2, 3] },
    ];
    expect(spelled(Harmony.spell(events, { key: "C major" }))).toEqual(
      "G#4 A4",
    );
  });

  test("the same input gives the same output", () => {
    const notes = line([60, 63, 66, 68, 70, 61, 65, 72]);
    expect(Harmony.spell(notes)).toEqual(Harmony.spell(notes));
  });

  test("nothing to spell, or options that aren't valid", () => {
    expect(Harmony.spell([])).toEqual([]);
    expect(Harmony.spell(null as unknown as [])).toEqual([]);
    const notes = line([61]);
    expect(
      spelled(Harmony.spell(notes, null as unknown as Harmony.SpellOptions)),
    ).toEqual(spelled(Harmony.spell(notes)));
    expect(spelled(Harmony.spell(notes, { key: "nope" }))).toEqual(
      spelled(Harmony.spell(notes)),
    );
    // bars off the grid: Harmony.analyze with one 4/4
    const bars = [{ start: 32 / 3, meter: "4/4" }];
    expect(spelled(Harmony.spell(notes, { bars }))).toEqual(
      spelled(Harmony.spell(notes)),
    );
  });
});

describe("defaults", () => {
  test("weights and vocabularies", () => {
    expect(Harmony.defaultWeights.keyChange).toBe(8);
    expect(Harmony.vocabularies.triads).toEqual(["", "m", "dim", "aug"]);
    expect(Object.isFrozen(Harmony.defaultWeights)).toBe(true);
  });
});
