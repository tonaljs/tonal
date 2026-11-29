import { describe, expect, test } from "vitest";
import * as BeatMap from "./index";

describe("@tonaljs/beat-map", () => {
  describe("fromTempos", () => {
    test("an entry at each change and one after the last", () => {
      expect(
        BeatMap.fromTempos([
          { position: 0, qpm: 120 },
          { position: 8, qpm: 60 },
        ]),
      ).toEqual([
        { position: [0, 1], time: 0 },
        { position: [8, 1], time: 4 },
        { position: [9, 1], time: 5 },
      ]);
    });

    test("one tempo", () => {
      expect(BeatMap.fromTempos([{ position: 0, qpm: 90 }])).toEqual([
        { position: [0, 1], time: 0 },
        { position: [1, 1], time: 60 / 90 },
      ]);
    });

    test("position 0 is at 0 seconds, the first tempo holds before it", () => {
      expect(BeatMap.fromTempos([{ position: 4, qpm: 120 }])).toEqual([
        { position: [4, 1], time: 2 },
        { position: [5, 1], time: 2.5 },
      ]);
    });

    test("in any order, positions as fractions and strings", () => {
      expect(
        BeatMap.fromTempos([
          { position: "3/2", qpm: 60 },
          { position: [0, 1], qpm: 120 },
        ]),
      ).toEqual([
        { position: [0, 1], time: 0 },
        { position: [3, 2], time: 0.75 },
        { position: [5, 2], time: 1.75 },
      ]);
    });

    test("the last of two changes at the same position", () => {
      expect(
        BeatMap.fromTempos([
          { position: 0, qpm: 120 },
          { position: 0, qpm: 60 },
        ]),
      ).toEqual([
        { position: [0, 1], time: 0 },
        { position: [1, 1], time: 1 },
      ]);
    });

    test("invalid changes are left out", () => {
      expect(
        BeatMap.fromTempos([
          { position: 0, qpm: 120 },
          { position: 2, qpm: 0 },
          { position: 3, qpm: -60 },
          { position: 4, qpm: NaN },
          { position: 5, qpm: Infinity },
          { position: 0.1, qpm: 60 },
          { position: "x", qpm: 60 },
          null as never,
        ]),
      ).toEqual([
        { position: [0, 1], time: 0 },
        { position: [1, 1], time: 0.5 },
      ]);
      expect(BeatMap.fromTempos([])).toEqual([]);
      expect(BeatMap.fromTempos(null as never)).toEqual([]);
    });

    test("tempos gives the changes back", () => {
      const changes = [
        { position: [0, 1], qpm: 120 },
        { position: [7, 2], qpm: 96 },
        { position: [12, 1], qpm: 140 },
      ] as BeatMap.Tempo[];
      const back = BeatMap.tempos(BeatMap.fromTempos(changes));
      expect(back.map((t) => t.position)).toEqual(
        changes.map((t) => t.position),
      );
      back.forEach((t, i) => expect(t.qpm).toBeCloseTo(changes[i].qpm, 9));
    });
  });

  describe("fromBeats", () => {
    test("a beat a quarter, from 0", () => {
      expect(BeatMap.fromBeats([0.5, 1, 1.52])).toEqual([
        { position: [0, 1], time: 0.5 },
        { position: [1, 1], time: 1 },
        { position: [2, 1], time: 1.52 },
      ]);
    });

    test("beat length and start", () => {
      expect(BeatMap.fromBeats([0, 1, 2], { beat: [3, 2], start: -3 })).toEqual(
        [
          { position: [-3, 1], time: 0 },
          { position: [-3, 2], time: 1 },
          { position: [0, 1], time: 2 },
        ],
      );
    });

    test("times that aren't valid are left out, with their beat", () => {
      expect(BeatMap.fromBeats([0, NaN, 1, 0.5, 2])).toEqual([
        { position: [0, 1], time: 0 },
        { position: [2, 1], time: 1 },
        { position: [4, 1], time: 2 },
      ]);
    });

    test("invalid options", () => {
      expect(BeatMap.fromBeats([0, 1], { beat: 0 })).toEqual([]);
      expect(BeatMap.fromBeats([0, 1], { beat: -1 })).toEqual([]);
      expect(BeatMap.fromBeats([0, 1], { start: "x" })).toEqual([]);
      expect(BeatMap.fromBeats(null as never)).toEqual([]);
    });
  });

  describe("toSeconds", () => {
    const map = BeatMap.fromTempos([
      { position: 0, qpm: 120 },
      { position: 8, qpm: 60 },
    ]);

    test("between entries", () => {
      expect(BeatMap.toSeconds(map, 0)).toBe(0);
      expect(BeatMap.toSeconds(map, [3, 2])).toBe(0.75);
      expect(BeatMap.toSeconds(map, "8")).toBe(4);
      expect(BeatMap.toSeconds(map, [17, 2])).toBe(4.5);
    });

    test("before the first and after the last, at the nearest rate", () => {
      expect(BeatMap.toSeconds(map, -2)).toBe(-1);
      expect(BeatMap.toSeconds(map, 12)).toBe(8);
      const beats = BeatMap.fromBeats([1, 2, 2.5]);
      expect(BeatMap.toSeconds(beats, -1)).toBe(0);
      expect(BeatMap.toSeconds(beats, 4)).toBe(3.5);
    });

    test("any number, not only exact ones", () => {
      expect(BeatMap.toSeconds(map, 0.1)).toBeCloseTo(0.05, 12);
      expect(BeatMap.toSeconds(map, 1 / 3)).toBeCloseTo(1 / 6, 12);
    });

    test("invalid", () => {
      expect(BeatMap.toSeconds(map, "x")).toBeNull();
      expect(BeatMap.toSeconds(map, NaN)).toBeNull();
      expect(BeatMap.toSeconds(map, Infinity)).toBeNull();
      expect(BeatMap.toSeconds([], 0)).toBeNull();
      expect(BeatMap.toSeconds([{ position: [0, 1], time: 0 }], 0)).toBeNull();
      expect(BeatMap.toSeconds(null as never, 0)).toBeNull();
    });
  });

  describe("toPosition", () => {
    const map = BeatMap.fromBeats([0.5, 1, 1.52, 2.01]);

    test("between entries", () => {
      expect(BeatMap.toPosition(map, 0.5)).toBe(0);
      expect(BeatMap.toPosition(map, 1.26)).toBe(1.5);
      expect(BeatMap.toPosition(map, 2.01)).toBe(3);
    });

    test("before the first and after the last, at the nearest rate", () => {
      expect(BeatMap.toPosition(map, 0)).toBe(-1);
      const tempo = BeatMap.fromTempos([{ position: 0, qpm: 60 }]);
      expect(BeatMap.toPosition(tempo, 10)).toBe(10);
    });

    test("the inverse of toSeconds", () => {
      for (const p of [-1, 0, 0.25, 1.5, 2.75, 5]) {
        const t = BeatMap.toSeconds(map, p) as number;
        expect(BeatMap.toPosition(map, t)).toBeCloseTo(p, 12);
      }
    });

    test("invalid", () => {
      expect(BeatMap.toPosition(map, NaN)).toBeNull();
      expect(BeatMap.toPosition(map, "1" as never)).toBeNull();
      expect(BeatMap.toPosition([], 0)).toBeNull();
    });
  });

  describe("tempos", () => {
    test("one for each pair of entries", () => {
      expect(BeatMap.tempos(BeatMap.fromBeats([0, 0.5, 1.5]))).toEqual([
        { position: [0, 1], qpm: 120 },
        { position: [1, 1], qpm: 60 },
      ]);
      expect(
        BeatMap.tempos(BeatMap.fromBeats([0, 1], { beat: [3, 2] })),
      ).toEqual([{ position: [0, 1], qpm: 90 }]);
    });

    test("empty", () => {
      expect(BeatMap.tempos([])).toEqual([]);
      expect(BeatMap.tempos(null as never)).toEqual([]);
    });
  });
});
