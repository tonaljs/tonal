import { describe, expectTypeOf, test } from "vitest";
import { get, KnownScaleTypeName, ScaleTypeName } from "./index";

describe("scale type name types", () => {
  test("any string is still a scale type name", () => {
    expectTypeOf<string>().toExtend<ScaleTypeName>();
    expectTypeOf(get).toBeCallableWith("my scale" as string);
    expectTypeOf(get).toBeCallableWith("101010110101");
    expectTypeOf(get).toBeCallableWith(2773);
  });

  test("scale type names are still strings", () => {
    expectTypeOf<ScaleTypeName>().toExtend<string>();
    expectTypeOf<KnownScaleTypeName>().toExtend<string>();
  });

  test("the known names don't collapse into string", () => {
    // `| string` would drop the known names from editor suggestions
    expectTypeOf<ScaleTypeName>().not.toEqualTypeOf<string>();
  });

  test("the dictionary's names and aliases are known", () => {
    expectTypeOf<"major">().toExtend<KnownScaleTypeName>();
    expectTypeOf<"ionian">().toExtend<KnownScaleTypeName>();
    expectTypeOf<"major pentatonic">().toExtend<KnownScaleTypeName>();
    expectTypeOf<"whole-half diminished">().toExtend<KnownScaleTypeName>();
    expectTypeOf<"dorian b5">().toExtend<KnownScaleTypeName>();
  });

  test("other strings aren't known names", () => {
    expectTypeOf<"">().not.toExtend<KnownScaleTypeName>();
    expectTypeOf<"Major">().not.toExtend<KnownScaleTypeName>();
    expectTypeOf<"C major">().not.toExtend<KnownScaleTypeName>();
    expectTypeOf<"101010110101">().not.toExtend<KnownScaleTypeName>();
  });
});
