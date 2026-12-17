import { describe, expectTypeOf, test } from "vitest";
import type { ChordTypeName } from "@tonaljs/chord-type";
import { getChord } from "./index";

describe("chord type names", () => {
  test("getChord suggests the known chord type names", () => {
    expectTypeOf(getChord).parameter(0).toEqualTypeOf<ChordTypeName>();
    expectTypeOf(getChord).toBeCallableWith("maj7", "C");
    expectTypeOf(getChord).toBeCallableWith("m7 b9" as string, "C");
  });
});
