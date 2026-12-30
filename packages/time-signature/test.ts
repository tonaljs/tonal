import { describe, expect, test } from "vitest";
import TimeSignature from "./index";

describe("time-signature", () => {
  test("get", () => {
    expect(TimeSignature.get("4/4")).toEqual({
      empty: false,
      name: "4/4",
      type: "simple",
      upper: 4,
      lower: 4,
      additive: [],
    });
  });

  test("get invalid", () => {
    expect(TimeSignature.get("0/0").empty).toBe(true);
  });

  test("does not throw on input that is not a time signature", () => {
    // Regression for #490: non-matching input
    // used to throw "Cannot read properties of undefined (reading 'split')".
    for (const input of ["", "x", "4", "/", "abc", "constructor"]) {
      expect(() => TimeSignature.get(input)).not.toThrow();
      expect(TimeSignature.get(input).empty).toBe(true);
    }
    // A valid signature still parses correctly.
    expect(TimeSignature.get("4/4").empty).toBe(false);
    expect(TimeSignature.get("4/4").name).toBe("4/4");
  });

  test("common time and cut time symbols", () => {
    expect(TimeSignature.get("C").name).toEqual("4/4");
    expect(TimeSignature.get("c").name).toEqual("4/4");
    expect(TimeSignature.get("C|").name).toEqual("2/2");
    expect(TimeSignature.get("¢").name).toEqual("2/2");
    expect(TimeSignature.parse("C")).toEqual([4, 4]);
  });

  test("simple", () => {
    expect(TimeSignature.get("4/4").type).toEqual("simple");
    expect(TimeSignature.get("3/4").type).toEqual("simple");
    expect(TimeSignature.get("2/4").type).toEqual("simple");
    expect(TimeSignature.get("2/2").type).toEqual("simple");
    // whatever the lower number is
    expect(TimeSignature.get("2/8").type).toEqual("simple");
    expect(TimeSignature.get("4/8").type).toEqual("simple");
    expect(TimeSignature.get("4/16").type).toEqual("simple");
  });
  test("compound", () => {
    expect(TimeSignature.get("3/8").type).toEqual("compound");
    expect(TimeSignature.get("6/8").type).toEqual("compound");
    expect(TimeSignature.get("9/8").type).toEqual("compound");
    expect(TimeSignature.get("12/8").type).toEqual("compound");
    expect(TimeSignature.get("6/16").type).toEqual("compound");
    expect(TimeSignature.get("9/16").type).toEqual("compound");
    expect(TimeSignature.get("12/16").type).toEqual("compound");
    expect(TimeSignature.get("6/32").type).toEqual("compound");
    expect(TimeSignature.get("6/4").type).toEqual("compound");
    expect(TimeSignature.get("9/4").type).toEqual("compound");
    expect(TimeSignature.get("12/4").type).toEqual("compound");
    expect(TimeSignature.get("6/2").type).toEqual("compound");
  });

  test("get invalid numbers", () => {
    for (const input of [
      [4, NaN],
      ["4", "x"],
      [-3, 4],
      [3, -4],
      [3.5, 4],
      [3, 4.5],
    ] as [number, number][]) {
      expect(TimeSignature.get(input).empty).toBe(true);
    }
    expect(TimeSignature.get([3, 4]).name).toEqual("3/4");
    expect(TimeSignature.get(["6", "8"]).name).toEqual("6/8");
  });

  test("irregular", () => {
    expect(TimeSignature.get("2+3+3/8").type).toEqual("irregular");
    expect(TimeSignature.get("3+2+2/8").type).toEqual("irregular");
    expect(TimeSignature.get("2+2/8").type).toEqual("irregular");
    expect(TimeSignature.get("5/8").type).toEqual("irregular");
    expect(TimeSignature.get("7/8").type).toEqual("irregular");
  });

  test("parses multi-digit groups anywhere in an additive signature", () => {
    for (const upper of ["12+3", "3+12", "3+12+4"]) {
      expect(TimeSignature.get(`${upper}/16`)).toEqual(
        TimeSignature.get([upper, "16"]),
      );
    }
    expect(TimeSignature.parse("3+12+4/16")).toEqual([[3, 12, 4], 16]);
    expect(TimeSignature.get("3++12/16").empty).toBe(true);
  });

  test("irrational", () => {
    expect(TimeSignature.get("12/10").type).toEqual("irrational");
    expect(TimeSignature.get("12/19").type).toEqual("irrational");
  });

  test("names", () => {
    expect(TimeSignature.names()).toEqual([
      "4/4",
      "3/4",
      "2/4",
      "2/2",
      "12/8",
      "9/8",
      "6/8",
      "3/8",
    ]);
  });
});
