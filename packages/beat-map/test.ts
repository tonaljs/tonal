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

    test.each([null, 0, 3])(
      "anchors position 0 when negative tempo changes precede a change at %s",
      (position) => {
        const changes = [
          { position: -4, qpm: 60 },
          { position: -2, qpm: 120 },
        ];
        if (position !== null) changes.push({ position, qpm: 60 });
        const map = BeatMap.fromTempos(changes);

        expect(BeatMap.toSeconds(map, 0)).toBe(0);
        expect(BeatMap.toPosition(map, 0)).toBe(0);
        expect(map.slice(0, 2)).toEqual([
          { position: [-4, 1], time: -3 },
          { position: [-2, 1], time: -1 },
        ]);
        expect(BeatMap.tempos(map).map((tempo) => tempo.qpm)).toEqual(
          changes.map((tempo) => tempo.qpm),
        );
      },
    );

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
  describe("quantize", () => {
    const positions = (qs: (BeatMap.Quantized | null)[]) =>
      qs.map((q) => q?.position ?? null);

    test("a division per beat, the remainder as offset", () => {
      expect(BeatMap.quantize([0.0625, 0.5625, 1, 1.3125, 1.6875])).toEqual([
        { position: [0, 1], offset: 0.0625, division: 2 },
        { position: [1, 2], offset: 0.0625, division: 2 },
        { position: [1, 1], offset: 0, division: 3 },
        { position: [4, 3], offset: expect.closeTo(-1 / 48, 12), division: 3 },
        { position: [5, 3], offset: expect.closeTo(1 / 48, 12), division: 3 },
      ]);
    });

    test("positions on the grid stay where they are", () => {
      const exact = [0, 1 / 4, 1 / 2, 1, 4 / 3, 5 / 3, 2, 2.5, 3, 19 / 6];
      const q = BeatMap.quantize(exact, { divisions: [1, 2, 3, 4, 6] });
      q.forEach((r, i) => {
        expect(r?.offset).toBeCloseTo(0, 12);
        expect(r && r.position[0] / r.position[1]).toBeCloseTo(exact[i], 12);
      });
      expect(q.map((r) => r?.division)).toEqual([4, 4, 4, 3, 3, 3, 2, 2, 6, 6]);
    });

    test("a beat already on a candidate's grid stays", () => {
      // 5/6 is within 0.2 of a step of the next downbeat, but it's on the 6 grid
      expect(
        BeatMap.quantize([5 / 6], { divisions: [1, 2, 3, 4, 6] })[0]?.position,
      ).toEqual([5, 6]);
      expect(
        BeatMap.quantize([0, 1 / 6, 1 / 4], { divisions: [1, 2, 3, 4, 6] }).map(
          (q) => q?.division,
        ),
      ).toEqual([4, 4, 4]);
    });

    test("the smallest division that fits", () => {
      expect(BeatMap.quantize([0.05, 0.45])[0]?.division).toBe(2);
      expect(BeatMap.quantize([0.02])[0]?.division).toBe(1);
    });

    test("two notes on one step only if played together", () => {
      // four loose sixteenths: 2 or 3 a beat would put two on one step
      expect(
        BeatMap.quantize([0, 0.27, 0.52, 0.74]).map((q) => q?.division),
      ).toEqual([4, 4, 4, 4]);
      // a chord played a little spread: one step
      expect(positions(BeatMap.quantize([0.5, 0.51, 0.52]))).toEqual([
        [1, 2],
        [1, 2],
        [1, 2],
      ]);
    });

    test("when no division fits, the least largest distance", () => {
      const q = BeatMap.quantize([0, 0.27, 0.52, 0.74], { divisions: [1, 3] });
      expect(q.map((r) => r?.division)).toEqual([3, 3, 3, 3]);
      expect(positions(q)).toEqual([
        [0, 1],
        [1, 3],
        [2, 3],
        [2, 3],
      ]);
    });

    test("divisions given by the caller", () => {
      // a swung off-beat: an eighth with [1, 2, 4], a triplet with [1, 3]
      expect(
        positions(BeatMap.quantize([0, 0.6], { divisions: [1, 2, 4] })),
      ).toEqual([
        [0, 1],
        [1, 2],
      ]);
      expect(
        positions(BeatMap.quantize([0, 0.6], { divisions: [3, 1] })),
      ).toEqual([
        [0, 1],
        [2, 3],
      ]);
    });

    test("an early note goes to the next beat", () => {
      expect(BeatMap.quantize([0.97])).toEqual([
        { position: [1, 1], offset: expect.closeTo(-0.03, 12), division: 1 },
      ]);
    });

    test("beat length and tolerance", () => {
      expect(
        positions(BeatMap.quantize([0.1, 1.6, 2.3], { beat: [3, 2] })),
      ).toEqual([
        [0, 1],
        [3, 2],
        [9, 4],
      ]);
      expect(
        BeatMap.quantize([0.3], { divisions: [1, 2], tolerance: 0.35 })[0]
          ?.division,
      ).toBe(1);
      expect(
        BeatMap.quantize([0.3], { divisions: [1, 2], tolerance: 0.25 })[0]
          ?.division,
      ).toBe(2);
    });

    test("negative positions", () => {
      expect(positions(BeatMap.quantize([-0.98, -0.5]))).toEqual([
        [-1, 1],
        [-1, 2],
      ]);
    });

    test("invalid", () => {
      expect(BeatMap.quantize([0, NaN, Infinity, "1" as never])).toEqual([
        { position: [0, 1], offset: 0, division: 1 },
        null,
        null,
        null,
      ]);
      expect(BeatMap.quantize([0], { divisions: [] })).toEqual([null]);
      expect(BeatMap.quantize([0], { divisions: [0, 1.5] })).toEqual([null]);
      expect(BeatMap.quantize([0], { beat: 0 })).toEqual([null]);
      expect(BeatMap.quantize([0], { tolerance: -1 })).toEqual([null]);
      expect(BeatMap.quantize([0], { tolerance: 0.6 })).toEqual([null]);
      expect(BeatMap.quantize(null as never)).toEqual([]);
    });
  });
  describe("groove", () => {
    const g: BeatMap.Groove = {
      division: 2,
      beat: [1, 1],
      offsets: [0.05, 0.12],
    };

    test("swing", () => {
      expect(BeatMap.swing(2)).toEqual({
        division: 2,
        beat: [1, 1],
        offsets: [0, expect.closeTo(1 / 6, 12)],
      });
      expect(BeatMap.swing(1)?.offsets).toEqual([0, 0]);
      expect(BeatMap.swing(3, { beat: [1, 2] })).toEqual({
        division: 2,
        beat: [1, 2],
        offsets: [0, 0.125],
      });
      expect(BeatMap.swing(0)).toBeNull();
      expect(BeatMap.swing(NaN)).toBeNull();
      expect(BeatMap.swing(2, { beat: 0 })).toBeNull();
    });

    test("applyGroove: the step's offset, in proportion between steps", () => {
      expect(BeatMap.applyGroove(g, 0)).toBeCloseTo(0.05, 12);
      expect(BeatMap.applyGroove(g, [1, 2])).toBeCloseTo(0.62, 12);
      expect(BeatMap.applyGroove(g, [1, 4])).toBeCloseTo(0.335, 12);
      expect(BeatMap.applyGroove(g, "3")).toBeCloseTo(3.05, 12);
      expect(BeatMap.applyGroove(g, -0.5)).toBeCloseTo(-0.38, 12);
      expect(BeatMap.applyGroove(BeatMap.swing(2)!, [3, 2])).toBeCloseTo(
        5 / 3,
        12,
      );
    });

    test("straighten is the inverse of applyGroove", () => {
      for (const p of [-1.3, -0.5, 0, 0.1, 0.5, 0.97, 0.99, 1, 2.25, 7.75]) {
        const played = BeatMap.applyGroove(g, p) as number;
        expect(BeatMap.straighten(g, played)).toBeCloseTo(p, 12);
      }
      const late = { division: 4, beat: [3, 2], offsets: [0.1, -0.05, 0.2, 0] };
      for (const p of [0, 0.3, 1.4, 1.5, 2.9, 4.4]) {
        const played = BeatMap.applyGroove(late as BeatMap.Groove, p) as number;
        expect(BeatMap.straighten(late as BeatMap.Groove, played)).toBeCloseTo(
          p,
          12,
        );
      }
    });

    test("straighten a swung eighth before quantize", () => {
      const swung = BeatMap.swing(1.8)!;
      const played = [0, 0.64, 1, 1.64];
      expect(BeatMap.quantize(played).map((q) => q?.position)).toEqual([
        [0, 1],
        [2, 3],
        [1, 1],
        [5, 3],
      ]);
      const straight = played.map(
        (p) => BeatMap.straighten(swung, p) as number,
      );
      expect(BeatMap.quantize(straight).map((q) => q?.position)).toEqual([
        [0, 1],
        [1, 2],
        [1, 1],
        [3, 2],
      ]);
    });

    test("velocityAt", () => {
      const v = { ...g, velocities: [1, 0.8] };
      expect(BeatMap.velocityAt(v, 0)).toBe(1);
      expect(BeatMap.velocityAt(v, [1, 2])).toBe(0.8);
      expect(BeatMap.velocityAt(v, [5, 2])).toBe(0.8);
      expect(BeatMap.velocityAt(v, -0.5)).toBe(0.8);
      expect(BeatMap.velocityAt(g, [1, 2])).toBe(1);
    });

    test("grooveFrom: the median offset of each step", () => {
      expect(
        BeatMap.grooveFrom(
          BeatMap.quantize([0.0625, 0.5625, 1.03125, 1.59375]),
        ),
      ).toEqual({ division: 2, beat: [1, 1], offsets: [0.046875, 0.078125] });
    });

    test("grooveFrom: steps with no notes in proportion, velocities", () => {
      expect(
        BeatMap.grooveFrom(BeatMap.quantize([0, 0.25, 0.5, 1, 1.5]), {
          division: 4,
          velocities: [100, 60, 80, 100, 80],
        }),
      ).toEqual({
        division: 4,
        beat: [1, 1],
        offsets: [0, 0, 0, 0],
        velocities: [1.25, 0.75, 1, 1],
      });
      const q = [
        { position: [0, 1], offset: 0.1, division: 4 },
        { position: [1, 2], offset: 0.2, division: 4 },
      ] as BeatMap.Quantized[];
      expect(BeatMap.grooveFrom(q, { division: 4 })?.offsets).toEqual([
        0.1,
        expect.closeTo(0.15, 12),
        0.2,
        expect.closeTo(0.15, 12),
      ]);
    });

    test("grooveFrom leaves out notes off its steps", () => {
      const q = [
        { position: [0, 1], offset: 0.1, division: 1 },
        { position: [1, 3], offset: 0.3, division: 3 },
      ] as BeatMap.Quantized[];
      expect(BeatMap.grooveFrom(q)?.offsets).toEqual([0.1, 0.1]);
      expect(BeatMap.grooveFrom([])?.offsets).toEqual([0, 0]);
    });

    test("grooveFrom: null if the groove would change the order of the notes", () => {
      const q = [
        { position: [0, 1], offset: 0.4, division: 4 },
        { position: [1, 4], offset: -0.1, division: 4 },
      ] as BeatMap.Quantized[];
      expect(BeatMap.grooveFrom(q, { division: 4 })).toBeNull();
    });

    test("two steps played at the same place aren't a groove", () => {
      // the second step 1e-14 after the first: the inverse would lose precision
      const flat = {
        division: 4,
        beat: [1, 1],
        offsets: [0.18541666666664014, -0.06458333333333144, 0, 0],
      } as BeatMap.Groove;
      expect(BeatMap.applyGroove(flat, 0)).toBeNull();
      expect(BeatMap.straighten(flat, 0)).toBeNull();
    });

    test("invalid", () => {
      const bad = {
        division: 2,
        beat: [1, 1],
        offsets: [0, 0.6],
      } as BeatMap.Groove;
      expect(BeatMap.applyGroove(bad, 0)).toBeNull();
      expect(BeatMap.straighten(bad, 0)).toBeNull();
      expect(BeatMap.velocityAt(bad, 0)).toBeNull();
      const short = {
        division: 2,
        beat: [1, 1],
        offsets: [0],
      } as BeatMap.Groove;
      expect(BeatMap.applyGroove(short, 0)).toBeNull();
      expect(BeatMap.applyGroove(null as never, 0)).toBeNull();
      expect(BeatMap.applyGroove(g, "x")).toBeNull();
      expect(BeatMap.straighten(g, NaN)).toBeNull();
      expect(BeatMap.grooveFrom(null as never)).toBeNull();
      expect(
        BeatMap.grooveFrom(["x", { position: [0, 1] }] as never)?.offsets,
      ).toEqual([0, 0]);
      expect(BeatMap.grooveFrom([], { division: 0 })).toBeNull();
      expect(BeatMap.grooveFrom([], { beat: -1 })).toBeNull();
    });
  });
});
