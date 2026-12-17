import { describe, expectTypeOf, test } from "vitest";
import { ChordTypeName, get, KnownChordTypeName } from "./index";

describe("chord type name types", () => {
  test("any string is still a chord type name", () => {
    expectTypeOf<string>().toExtend<ChordTypeName>();
    expectTypeOf(get).toBeCallableWith("m7 b9" as string);
    expectTypeOf(get).toBeCallableWith("100010010000");
    expectTypeOf(get).toBeCallableWith(2192);
  });

  test("chord type names are still strings", () => {
    expectTypeOf<ChordTypeName>().toExtend<string>();
    expectTypeOf<KnownChordTypeName>().toExtend<string>();
  });

  test("the known names don't collapse into string", () => {
    // `| string` would drop the known names from editor suggestions
    expectTypeOf<ChordTypeName>().not.toEqualTypeOf<string>();
  });

  test("the dictionary's names and symbols are known", () => {
    expectTypeOf<"major">().toExtend<KnownChordTypeName>();
    expectTypeOf<"major seventh">().toExtend<KnownChordTypeName>();
    expectTypeOf<"maj7">().toExtend<KnownChordTypeName>();
    expectTypeOf<"Δ">().toExtend<KnownChordTypeName>();
    expectTypeOf<"m7b5">().toExtend<KnownChordTypeName>();
    expectTypeOf<"7#5sus4">().toExtend<KnownChordTypeName>();
    expectTypeOf<"11b9">().toExtend<KnownChordTypeName>();
  });

  test("other strings aren't known names", () => {
    expectTypeOf<"">().not.toExtend<KnownChordTypeName>();
    expectTypeOf<"maj 7">().not.toExtend<KnownChordTypeName>();
    expectTypeOf<"Cmaj7">().not.toExtend<KnownChordTypeName>();
    expectTypeOf<"100010010000">().not.toExtend<KnownChordTypeName>();
  });
});
