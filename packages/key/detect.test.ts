import { describe, expect, test } from "vitest";
import { detect } from "./index";

const names = (keys: { name: string }[], n = 3) =>
  keys.slice(0, n).map((k) => k.name);

describe("Key.detect", () => {
  test("a scale and a cadence", () => {
    expect(detect(["C4", "E4", "G4", "F4", "D4", "B3", "C4"])[0]).toEqual({
      name: "C major",
      tonic: "C",
      type: "major",
      score: expect.closeTo(0.8865, 4),
    });
    expect(names(detect(["A3", "C4", "E4", "G#4", "B4", "A4"]), 2)).toEqual([
      "A minor",
      "A major",
    ]);
  });

  test("24 keys, best first, each tonic once per type", () => {
    const keys = detect(["D", "F#", "A", "G", "E", "C#", "D"]);
    expect(keys).toHaveLength(24);
    expect(keys[0].name).toBe("D major");
    for (let i = 1; i < keys.length; i++)
      expect(keys[i - 1].score).toBeGreaterThanOrEqual(keys[i].score);
    expect(new Set(keys.map((k) => k.name)).size).toBe(24);
  });

  test("names, MIDI numbers and pitch classes are the same notes", () => {
    const a = detect(["E4", "G#4", "B4", "E5", "F#4", "D#5"]);
    expect(detect([64, 68, 71, 76, 66, 75])).toEqual(a);
    expect(detect(["Fb", "Ab", "Cb", "E", "F#", "Eb"])).toEqual(a);
    expect(a[0].name).toBe("E major");
  });

  test("events weighted by duration", () => {
    const melody = [
      { value: "D4", duration: 2 },
      { value: "F4", duration: 1 },
      { value: "A4", duration: 1 },
      { value: "C#5", duration: [1, 2] as [number, number] },
      { value: "D5", duration: "2" },
    ];
    const keys = detect(melody);
    expect(keys.slice(0, 2).map((k) => [k.name, k.score.toFixed(2)])).toEqual([
      ["D minor", "0.64"],
      ["D major", "0.49"],
    ]);
    // C, the same notes: a long C weighs more than once
    const notes = ["C4", "E4", "G4", "A4"];
    expect(detect(notes)[0].name).toBe("C major");
    expect(
      detect([
        ...notes.map((value) => ({ value })),
        { value: "A3", duration: 3 },
      ])[0].name,
    ).toBe("A minor");
    // seconds work as weights
    expect(
      detect(melody.map((e, i) => ({ value: e.value, duration: 0.3 + i })))[0]
        .name,
    ).toBe("D minor");
  });

  test("tonics spelled by key signature", () => {
    const tonics = (type: string) =>
      detect(["C", "E", "G"])
        .filter((k) => k.type === type)
        .map((k) => k.tonic)
        .sort();
    expect(tonics("major")).toEqual("A Ab B Bb C D Db E Eb F F# G".split(" "));
    expect(tonics("minor")).toEqual("A B Bb C C# D D# E F F# G G#".split(" "));
  });

  test("profiles", () => {
    const notes = ["A3", "C4", "E4", "G#4", "B4", "A4"];
    for (const profile of [
      "temperley",
      "krumhansl",
      "aarden",
      "bellman",
      "simple",
    ] as const)
      expect(detect(notes, { profile })[0].name).toBe("A minor");
    // a custom profile: only the tonic
    const tonic = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const keys = detect(["G", "G", "D"], {
      profile: { major: tonic, minor: tonic },
    });
    expect(keys[0].tonic).toBe("G");
    // ties: fewer accidentals, then major
    expect(names(keys, 2)).toEqual(["G major", "G minor"]);
  });

  test("ties go to fewer accidentals, then major, then the tonic from C", () => {
    // symmetric notes: a whole-tone scale fits keys a whole tone apart
    const keys = detect(["C", "D", "E", "F#", "G#", "A#"], {
      profile: "simple",
    });
    expect(names(keys, 6)).toEqual([
      "F major",
      "G major",
      "Eb major",
      "A major",
      "Db major",
      "B major",
    ]);
    expect(keys[5].score).toBeCloseTo(keys[0].score, 12);
  });

  test("empty and invalid", () => {
    expect(detect([])).toEqual([]);
    expect(detect(["X", "", null as never, {} as never])).toEqual([]);
    expect(detect("C E G" as never)).toEqual([]);
    expect(detect("C C# D D# E F F# G G# A A# B".split(" "))).toEqual([]);
    expect(detect(["C", "E", "G"], { profile: "nope" as never })).toEqual([]);
    expect(
      detect(["C", "E", "G"], { profile: { major: [1], minor: [] } }),
    ).toEqual([]);
    // invalid notes and durations are left out
    expect(
      detect([
        "C",
        "X",
        "E",
        { value: "F#", duration: -1 },
        { value: "F#", duration: "x" },
        "G",
      ]),
    ).toEqual(detect(["C", "E", "G"]));
  });
});
