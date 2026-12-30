import { euclid } from "@tonaljs/rhythm-pattern";
import { describe, expect, test } from "vitest";
import * as Time from "./index";

describe("@tonaljs/time", () => {
  describe("fraction", () => {
    test("fractions, numbers and strings", () => {
      expect(Time.fraction([2, 4])).toEqual([1, 2]);
      expect(Time.fraction([3, -6])).toEqual([-1, 2]);
      expect(Time.fraction([0, 5])).toEqual([0, 1]);
      expect(Time.fraction(1.5)).toEqual([3, 2]);
      expect(Time.fraction(3)).toEqual([3, 1]);
      expect(Time.fraction(-0.25)).toEqual([-1, 4]);
      expect(Time.fraction(1 / 1024)).toEqual([1, 1024]);
      expect(Time.fraction("6/4")).toEqual([3, 2]);
      expect(Time.fraction(" -1/3 ")).toEqual([-1, 3]);
      expect(Time.fraction("1.5")).toEqual([3, 2]);
      expect(Time.fraction("2")).toEqual([2, 1]);
    });

    test("numbers that aren't exact", () => {
      expect(Time.fraction(0.1)).toBeNull();
      expect(Time.fraction(1 / 3)).toBeNull();
      expect(Time.fraction(1 / 2048)).toBeNull();
      expect(Time.fraction("0.1")).toBeNull();
    });

    test("invalid", () => {
      expect(Time.fraction([1, 0])).toBeNull();
      expect(Time.fraction([1.5, 2])).toBeNull();
      expect(Time.fraction([2 ** 60, 3])).toBeNull();
      expect(Time.fraction(NaN)).toBeNull();
      expect(Time.fraction(Infinity)).toBeNull();
      expect(Time.fraction("x")).toBeNull();
      expect(Time.fraction("1/0")).toBeNull();
      expect(Time.fraction([1] as never)).toBeNull();
      expect(Time.fraction(null as never)).toBeNull();
    });
  });

  describe("reduced and unreduced inputs give the same results", () => {
    // every value as a reduced fraction, the same fraction unreduced (times
    // 3/3, with a negative denominator), a number and a string
    const values: Time.Fraction[] = [
      [0, 1],
      [1, 1],
      [-1, 1],
      [1, 3],
      [-5, 6],
      [7, 2],
      [13, 3],
      [-1, 1024],
      [255, 4],
    ];
    const forms = (x: Time.Fraction): Time.TimeValue[] => [
      x,
      [x[0] * 3, x[1] * 3],
      [-x[0] * 3, -x[1] * 3],
      `${x[0]}/${x[1]}`,
      ...(Number.isInteger(x[0] * (1024 / x[1])) ? [x[0] / x[1]] : []),
    ];
    type Op = (a: Time.TimeValue, b: Time.TimeValue) => unknown;
    const ops: Record<string, Op> = {
      add: Time.add,
      sub: Time.sub,
      mul: Time.mul,
      div: Time.div,
      compare: Time.compare,
      equal: Time.equal,
    };
    for (const [name, op] of Object.entries(ops)) {
      test(name, () => {
        for (const a of values) {
          for (const b of values) {
            const expected = op(a, b);
            for (const fa of forms(a)) {
              for (const fb of forms(b)) {
                expect(op(fa, fb)).toEqual(expected);
              }
            }
          }
        }
      });
    }
    test("the same results as the reference, on random values", () => {
      // the functions before the fast path, as the reference
      const gcd = (a: number, b: number): number =>
        b === 0 ? Math.abs(a) : gcd(b, a % b);
      const reduce = (n: number, d: number): Time.Fraction | null => {
        if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0)
          return null;
        const g = gcd(n, d) || 1;
        const sign = d < 0 ? -1 : 1;
        return [(sign * n) / g + 0, (sign * d) / g];
      };
      const f = (x: Time.Fraction) => reduce(x[0], x[1]);
      type F = Time.Fraction | null;
      const ref: Record<string, (x: F, y: F) => unknown> = {
        add: (x: F, y: F) =>
          x && y && reduce(x[0] * y[1] + y[0] * x[1], x[1] * y[1]),
        sub: (x: F, y: F) =>
          x && y && reduce(x[0] * y[1] - y[0] * x[1], x[1] * y[1]),
        mul: (x: F, y: F) => x && y && reduce(x[0] * y[0], x[1] * y[1]),
        div: (x: F, y: F) => x && y && reduce(x[0] * y[1], x[1] * y[0]),
        compare: (x: F, y: F) =>
          x && y ? Math.sign(x[0] * y[1] - y[0] * x[1]) : 0,
        equal: (x: F, y: F) => !!x && !!y && x[0] === y[0] && x[1] === y[1],
      };
      // a seeded generator: small terms, common factors, large terms
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const int = (max: number) =>
        Math.floor(rnd() * max) * (rnd() < 0.3 ? -1 : 1);
      const scales = [1, 2, 3, 12, 1024, 2 ** 20, 2 ** 26];
      const value = (): Time.Fraction => {
        const k = scales[Math.floor(rnd() * scales.length)];
        const d = (Math.floor(rnd() * 12) + 1) * (rnd() < 0.1 ? -1 : 1);
        return [int(64) * k, d * k];
      };
      for (let i = 0; i < 20000; i++) {
        const a = value();
        const b = value();
        for (const [name, op] of Object.entries(ref)) {
          const expected = op(f(a), f(b)) || (name === "compare" ? 0 : null);
          expect(ops[name](a, b)).toEqual(
            name === "equal" ? !!expected : expected,
          );
        }
        expect(Time.toNumber(a)).toBe(f(a) ? f(a)![0] / f(a)![1] : null);
        expect(Time.fraction(a)).toEqual(f(a));
      }
    });
    test("compare matches exact arithmetic", () => {
      const big = Number.MAX_SAFE_INTEGER;
      const pairs: [Time.Fraction, Time.Fraction][] = [
        [
          [1, 3],
          [1, 2],
        ],
        [
          [-1, 3],
          [-1, 2],
        ],
        [
          [2, 4],
          [1, 2],
        ],
        [
          [1, -2],
          [-1, 2],
        ],
        [
          [big, 1],
          [big - 1, 1],
        ],
        [
          [big, 3],
          [big, 2],
        ],
      ];
      const positive = ([n, d]: Time.Fraction) => (d < 0 ? [-n, -d] : [n, d]);
      for (const [a, b] of pairs) {
        const [an, ad] = positive(a);
        const [bn, bd] = positive(b);
        const l = BigInt(an) * BigInt(bd);
        const r = BigInt(bn) * BigInt(ad);
        expect(Time.compare(a, b)).toBe(l === r ? 0 : l < r ? -1 : 1);
      }
    });
    test("invalid values stay invalid", () => {
      const invalid = [
        [1, 0],
        [1.5, 2],
        [NaN, 1],
        [1, Infinity],
        [1],
        [1, 2, 3],
        ["1", 2],
        [2 ** 53, 1],
      ];
      for (const x of invalid as unknown as Time.Fraction[]) {
        expect(Time.fraction(x)).toBe(null);
        expect(Time.add(x, [1, 1])).toBe(null);
        expect(Time.compare(x, [1, 1])).toBe(0);
        expect(Time.compare([1, 1], x)).toBe(0);
        expect(Time.equal(x, x)).toBe(false);
        expect(Time.toNumber(x)).toBe(null);
        expect(Time.toString(x)).toBe("");
      }
    });
    test("-0 and zero", () => {
      expect(Object.is(Time.fraction([-0, 1])![0], 0)).toBe(true);
      expect(Object.is(Time.add([-0, 1], [-0, 1])![0], 0)).toBe(true);
      expect(Time.fraction([0, 5])).toEqual([0, 1]);
      expect(Object.is(Time.compare([0, 1], [-0, 1]), 0)).toBe(true);
      expect(Object.is(Time.compare([-1, 2], [-1, 2]), 0)).toBe(true);
    });
    test("results are new arrays", () => {
      const x: Time.Fraction = [3, 2];
      expect(Time.fraction(x)).not.toBe(x);
      expect(Time.fraction(x)).toEqual(x);
      expect(Time.add(x, 0)).not.toBe(x);
      expect(Time.mul(x, 1)).not.toBe(x);
    });
  });

  describe("arithmetic", () => {
    test("add, sub, mul, div", () => {
      expect(Time.add([1, 3], [1, 6])).toEqual([1, 2]);
      expect(Time.add(4, "1/3")).toEqual([13, 3]);
      expect(Time.sub(4, [1, 3])).toEqual([11, 3]);
      expect(Time.sub([1, 2], 1)).toEqual([-1, 2]);
      expect(Time.mul([1, 2], [2, 3])).toEqual([1, 3]);
      expect(Time.mul([3, 2], 4)).toEqual([6, 1]);
      expect(Time.div(4, [1, 3])).toEqual([12, 1]);
      expect(Time.div(1, 0)).toBeNull();
      expect(Time.add(1, "x")).toBeNull();
    });

    test("the float failures of the research are exact", () => {
      // 84 triplet eighths: 7 bars of 4/4 (floats give 27.999999999999968)
      let pos: Time.Fraction = [0, 1];
      for (let i = 0; i < 84; i++) pos = Time.add(pos, [1, 3]) as Time.Fraction;
      expect(pos).toEqual([28, 1]);
      expect(Time.toBarBeat(pos, "4/4")).toEqual("8:1");
      // six triplet sixteenths are one beat (floats give 0.9999999999999999)
      let beat: Time.Fraction = [0, 1];
      for (let i = 0; i < 6; i++)
        beat = Time.add(beat, [1, 6]) as Time.Fraction;
      expect(beat).toEqual([1, 1]);
    });

    test("compare and equal", () => {
      expect(Time.compare([1, 3], 0.5)).toBe(-1);
      expect(Time.compare("1/2", 0.5)).toBe(0);
      expect(Time.compare(2, [3, 2])).toBe(1);
      expect(Time.compare(1, "x")).toBe(0);
      const list: Time.TimeValue[] = [[3, 2], [1, 3], 1];
      expect(list.sort(Time.compare)).toEqual([[1, 3], 1, [3, 2]]);
      expect(Time.equal([2, 4], 0.5)).toBe(true);
      expect(Time.equal("1/2", [1, 3])).toBe(false);
      expect(Time.equal("x", "x")).toBe(false);
    });

    test("toNumber and toString", () => {
      expect(Time.toNumber([3, 2])).toBe(1.5);
      expect(Time.toNumber("x")).toBeNull();
      expect(Time.toString([3, 2])).toBe("3/2");
      expect(Time.toString(4)).toBe("4");
      expect(Time.toString([-2, 4])).toBe("-1/2");
      expect(Time.toString("x")).toBe("");
    });

    test("JSON round trip", () => {
      const value = Time.fraction("6/8");
      expect(Time.equal(JSON.parse(JSON.stringify(value)), [3, 4])).toBe(true);
    });
  });

  describe("meter", () => {
    test("bar, beat and pulses", () => {
      expect(Time.meter("4/4")).toEqual({
        empty: false,
        name: "4/4",
        bar: [4, 1],
        beat: [1, 1],
        pulses: [
          [1, 1],
          [1, 1],
          [1, 1],
          [1, 1],
        ],
      });
      expect(Time.meter("3/4").pulses).toHaveLength(3);
      expect(Time.meter("2/2").beat).toEqual([2, 1]);
      expect(Time.meter("2/2").pulses).toEqual([
        [2, 1],
        [2, 1],
      ]);
      // compound: the beat is the eighth, the pulses dotted quarters
      expect(Time.meter("6/8")).toEqual({
        empty: false,
        name: "6/8",
        bar: [3, 1],
        beat: [1, 2],
        pulses: [
          [3, 2],
          [3, 2],
        ],
      });
      expect(Time.meter("12/8").pulses).toHaveLength(4);
      expect(Time.meter("3/8").pulses).toEqual([[3, 2]]);
      expect(Time.meter("6/4").pulses).toEqual([
        [3, 1],
        [3, 1],
      ]);
      // additive: one pulse per group
      expect(Time.meter("2+2+3/8").bar).toEqual([7, 2]);
      expect(Time.meter("2+2+3/8").beat).toEqual([1, 2]);
      expect(Time.meter("2+2+3/8").pulses).toEqual([
        [1, 1],
        [1, 1],
        [3, 2],
      ]);
      // not grouped by guess
      expect(Time.meter("7/8").pulses).toHaveLength(7);
      expect(Time.meter("C").name).toBe("4/4");
    });

    test("a meter is returned as is", () => {
      const m = Time.meter("6/8");
      expect(Time.meter(m)).toBe(m);
    });

    test("invalid", () => {
      expect(Time.meter("x").empty).toBe(true);
      expect(Time.meter("x").pulses).toEqual([]);
      expect(Time.meter({} as never).empty).toBe(true);
      expect(Time.meter({ bar: 1, beat: 1, pulses: 5 } as never).empty).toBe(
        true,
      );
    });
  });

  test("duration", () => {
    expect(Time.duration("q")).toEqual([1, 1]);
    expect(Time.duration("q.")).toEqual([3, 2]);
    expect(Time.duration("e")).toEqual([1, 2]);
    expect(Time.duration("w")).toEqual([4, 1]);
    expect(Time.duration("sixteenth")).toEqual([1, 4]);
    expect(Time.mul(Time.duration("e") ?? 0, [2, 3])).toEqual([1, 3]);
    expect(Time.duration("x")).toBeNull();
  });

  describe("bar and beat", () => {
    test("fromBarBeat", () => {
      expect(Time.fromBarBeat("1:1", "4/4")).toEqual([0, 1]);
      expect(Time.fromBarBeat("2:3", "4/4")).toEqual([6, 1]);
      expect(Time.fromBarBeat("2:3+1/3", "4/4")).toEqual([19, 3]);
      // the beat is the lower note: in 6/8, beat 4 is the second dotted quarter
      expect(Time.fromBarBeat("1:4", "6/8")).toEqual([3, 2]);
      expect(Time.fromBarBeat("1:2", "6/8")).toEqual([1, 2]);
      expect(Time.fromBarBeat("1:3", "3/8")).toEqual([1, 1]);
      // 2+2+3/8 counts seven eighths, like 7/8
      expect(Time.fromBarBeat("2:5", "2+2+3/8")).toEqual([11, 2]);
      expect(Time.fromBarBeat("2:5", "7/8")).toEqual([11, 2]);
      expect(Time.fromBarBeat("2:1", Time.meter("3/4"))).toEqual([3, 1]);
    });

    test("toBarBeat and round trips", () => {
      expect(Time.toBarBeat([19, 3], "4/4")).toBe("2:3+1/3");
      expect(Time.toBarBeat(28, "4/4")).toBe("8:1");
      expect(Time.toBarBeat([5, 2], "2+2+3/8")).toBe("1:6");
      expect(Time.toBarBeat([7, 2], "2+2+3/8")).toBe("2:1");
      expect(Time.toBarBeat([3, 2], "6/8")).toBe("1:4");
      expect(Time.toBarBeat([2, 3], "6/8")).toBe("1:2+1/3");
      const cases: [string, string][] = [
        ["1:1", "4/4"],
        ["3:2", "4/4"],
        ["4:4+1/3", "4/4"],
        ["12:2+3/4", "4/4"],
        ["5:5+2/3", "6/8"],
        ["3:6+1/2", "2+2+3/8"],
        ["1:6", "6/8"],
        ["2:7", "7/8"],
      ];
      for (const [text, sig] of cases) {
        expect(Time.toBarBeat(Time.fromBarBeat(text, sig) ?? -1, sig)).toBe(
          text,
        );
      }
    });

    test("septuplets stay exact", () => {
      const septuplet: Time.Fraction = [1, 7];
      expect(Time.toBarBeat(Time.mul(septuplet, 6) ?? -1, "4/4")).toBe(
        "1:1+6/7",
      );
    });

    test("invalid", () => {
      expect(Time.fromBarBeat("0:1", "4/4")).toBeNull();
      expect(Time.fromBarBeat("1:5", "4/4")).toBeNull();
      expect(Time.fromBarBeat("1:7", "6/8")).toBeNull();
      expect(Time.fromBarBeat("1:1+3/2", "4/4")).toBeNull();
      expect(Time.fromBarBeat("1:1+1/0", "4/4")).toBeNull();
      expect(Time.fromBarBeat("x", "4/4")).toBeNull();
      expect(Time.fromBarBeat("1:1", "x")).toBeNull();
      expect(Time.fromBarBeat("99999999999999999999:1", "4/4")).toBeNull();
      expect(Time.toBarBeat(-1, "4/4")).toBe("");
      expect(Time.toBarBeat("x", "4/4")).toBe("");
      expect(Time.toBarBeat(1, "x")).toBe("");
    });
  });

  describe("metricWeight", () => {
    const weights = (ts: string, step: Time.TimeValue, count: number) =>
      Array.from({ length: count }, (_, i) =>
        Time.metricWeight(Time.mul(step, i) as Time.Fraction, ts),
      );

    test("simple meters", () => {
      expect(weights("4/4", [1, 2], 8)).toEqual([
        1,
        1 / 8,
        1 / 4,
        1 / 8,
        1 / 2,
        1 / 8,
        1 / 4,
        1 / 8,
      ]);
      expect(weights("3/4", [1, 2], 6)).toEqual([
        1,
        1 / 4,
        1 / 2,
        1 / 4,
        1 / 2,
        1 / 4,
      ]);
      expect(weights("2/4", [1, 4], 4)).toEqual([1, 1 / 8, 1 / 4, 1 / 8]);
      expect(weights("2/2", 1, 4)).toEqual([1, 1 / 4, 1 / 2, 1 / 4]);
      expect(weights("8/4", 1, 8)).toEqual([
        1,
        1 / 8,
        1 / 4,
        1 / 8,
        1 / 2,
        1 / 8,
        1 / 4,
        1 / 8,
      ]);
      expect(weights("6/4", 1, 6)).toEqual([
        1,
        1 / 4,
        1 / 4,
        1 / 2,
        1 / 4,
        1 / 4,
      ]);
    });

    test("compound meters", () => {
      expect(weights("6/8", [1, 2], 6)).toEqual([
        1,
        1 / 4,
        1 / 4,
        1 / 2,
        1 / 4,
        1 / 4,
      ]);
      expect(weights("12/8", [3, 2], 4)).toEqual([1, 1 / 4, 1 / 2, 1 / 4]);
      expect(weights("3/8", [1, 2], 3)).toEqual([1, 1 / 2, 1 / 2]);
      expect(Time.metricWeight([1, 4], "6/8")).toBe(1 / 8);
    });

    test("additive and other meters", () => {
      expect(weights("2+2+3/8", [1, 2], 7)).toEqual([
        1,
        1 / 4,
        1 / 2,
        1 / 4,
        1 / 2,
        1 / 4,
        1 / 4,
      ]);
      expect(weights("7/8", [1, 2], 7)).toEqual([
        1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5,
      ]);
      expect(weights("5/4", 1, 5)).toEqual([1, 0.5, 0.5, 0.5, 0.5]);
    });

    test("triplets and finer", () => {
      expect(weights("4/4", [1, 3], 3)).toEqual([1, 1 / 8, 1 / 8]);
      expect(Time.metricWeight([1, 4], "4/4")).toBe(1 / 16);
      expect(Time.metricWeight([1, 8], "4/4")).toBe(1 / 32);
      expect(Time.metricWeight([1, 6], "4/4")).toBe(1 / 16);
      expect(Time.metricWeight([1, 5], "4/4")).toBe(1 / 8);
    });

    test("in its bar", () => {
      expect(Time.metricWeight(6, "4/4")).toBe(0.5);
      expect(Time.metricWeight(8, "4/4")).toBe(1);
      expect(Time.metricWeight(-1, "4/4")).toBe(1 / 4);
      expect(Time.metricWeight("9/2", "6/8")).toBe(0.5);
      expect(Time.metricWeight(1, Time.meter("2+2+3/8"))).toBe(0.5);
    });

    test("invalid", () => {
      expect(Time.metricWeight(0.1, "4/4")).toBeNull();
      expect(Time.metricWeight("x", "4/4")).toBeNull();
      expect(Time.metricWeight(0, "x" as never)).toBeNull();
    });
  });

  describe("onsets", () => {
    test("rhythm patterns to positions", () => {
      expect(Time.onsets(euclid(8, 3), [1, 2])).toEqual([
        [0, 1],
        [3, 2],
        [3, 1],
      ]);
      expect(Time.onsets([1, 1, 1], [1, 3], 4)).toEqual([
        [4, 1],
        [13, 3],
        [14, 3],
      ]);
      expect(Time.onsets([1, 0, 1], 0.5, "1/2")).toEqual([
        [1, 2],
        [3, 2],
      ]);
      expect(Time.onsets([], [1, 2])).toEqual([]);
    });

    test("invalid", () => {
      expect(Time.onsets([1, 2], [1, 2])).toEqual([]);
      expect(Time.onsets([1], "x")).toEqual([]);
      expect(Time.onsets([1], 1, 0.1)).toEqual([]);
      expect(Time.onsets("x" as never, 1)).toEqual([]);
    });
  });
});
