import { tokenize } from "@tonaljs/chord";
import { distance, transpose } from "@tonaljs/pitch-distance";
import { interval } from "@tonaljs/pitch-interval";
import { note, NoteLiteral } from "@tonaljs/pitch-note";
import { RomanNumeral, get as romanNumeral } from "@tonaljs/roman-numeral";
import {
  chordType as chordTypeInfo,
  chordTypeOf,
  isChordType,
} from "./chord-type";

/**
 * Convert a list of roman numeral chords to chord symbols in the given tonic.
 * Returns one chord symbol per numeral, and "" for a numeral that is not
 * valid or has an unknown chord type. A bass after a slash is a degree of the
 * chord: "I/3" is "C/E" and "ii7/3" is "Dm7/F" in C.
 *
 * A lowercase roman numeral is a minor chord: "ii" is "Dm" and "ii7" is "Dm7"
 * in C. A chord type that already has its own quality, like "viio", "iim7" or
 * "ii+", is kept as written. With alterations, the third becomes minor and the
 * rest is kept: "ii7b9" is "Dm7b9" and "ii7b5" is "Dm7b5" (half-diminished).
 *
 * An applied chord, like "V7/V", is a chord on a degree of another degree's
 * major scale: "V7/V" is "D7" in C. Applied chords can nest ("V/V/V" is "A").
 *
 * A bass degree without accidentals is the note of the chord with that number:
 * "ii7/3" is "Dm7/F" and "V7/7" is "G7/F" in C. When the chord doesn't have
 * it, or when it has accidentals, it's counted from the major scale of the
 * chord root: "vi/7" is "Am/G#", and "vi/b7" is "Am/G". The bass can also be a
 * note name ("I/E" is "C/E"), which doesn't transpose. "I6/9" is a 6/9 chord.
 *
 * @param tonic - the tonic of the key, like "C"
 * @param chords - roman numeral chords, like ["I", "ii7", "V7"]
 * @example
 * Progression.fromRomanNumerals("C", ["I", "IIm7", "V7"]); // => ["C", "Dm7", "G7"]
 * Progression.fromRomanNumerals("C", ["I", "vi", "ii7", "V7"]); // => ["C", "Am", "Dm7", "G7"]
 * Progression.fromRomanNumerals("C", ["I", "V7/ii", "ii", "V7"]); // => ["C", "A7", "Dm", "G7"]
 * Progression.fromRomanNumerals("C", ["I", "V7/V", "x"]); // => ["C", "D7", ""]
 * Progression.fromRomanNumerals("C", ["I/3", "ii7/3", "V7/7", "I/b7"]); // => ["C/E", "Dm7/F", "G7/F", "C/Bb"]
 */
export function fromRomanNumerals(
  tonic: NoteLiteral,
  chords: string[],
): string[] {
  if (!Array.isArray(chords)) return [];
  return chords.map((chord) => {
    const rn = romanNumeral(chord);
    if (rn.empty) return "";
    const root = transpose(tonic, interval(rn));
    const type = leadsheetType(rn, root);
    return root && type !== undefined ? root + type : "";
  });
}

// The chord type of a roman numeral in leadsheet notation, with an optional
// bass ("I/3" and "I/E" are both "C/E"), or undefined when it isn't a known
// chord type. A written chord type is read first, so "I6/9" is a 6/9 chord,
// not a 6 chord over its 9th.
function leadsheetType(rn: RomanNumeral, root: string): string | undefined {
  const written = rn.chordType;
  if (isChordType(written)) return chordTypeOf(rn.major, written);

  const slash = written.lastIndexOf("/");
  if (slash === -1) return undefined;
  const type = written.slice(0, slash);
  if (!isChordType(type)) return undefined;
  const name = chordTypeOf(rn.major, type);
  const bass = bassNote(root, name, written.slice(slash + 1));
  return bass ? name + "/" + bass : undefined;
}

// The bass note of a slash chord: a degree ("3", "b7") or a note name ("E").
// A degree without accidentals is the note of the chord with that number, if
// it has one. Any other is counted from the major scale of the root.
function bassNote(
  root: string,
  type: string,
  bass: string,
): string | undefined {
  const degree = /^(b+|#+)?([1-7])$/.exec(bass);
  if (degree) {
    const acc = degree[1] ?? "";
    const num = +degree[2];
    const alt = acc.startsWith("b") ? -acc.length : acc.length;
    const natural = interval({ step: num - 1, alt, dir: 1 }).name;
    const ivl = acc ? natural : (chordTone(type, num, natural) ?? natural);
    return transpose(root, ivl) || undefined;
  }
  const parsed = note(bass);
  return !parsed.empty && parsed.name === parsed.pc ? parsed.pc : undefined;
}

// The interval of a chord type with the given number, the natural one if it
// has more than one (like the fifths of an altered chord). A 10th is a third,
// but a 9th, an 11th and a 13th aren't a 2nd, a 4th and a 6th.
function chordTone(
  type: string,
  num: number,
  natural: string,
): string | undefined {
  const tones = chordTypeInfo(type).intervals.filter((name) => {
    const ivl = interval(name).num;
    return ivl === num || (num % 2 === 1 && ivl === num + 7);
  });
  return tones.includes(natural) ? natural : tones[0];
}

// The degree of a bass note counted from the major scale of the chord root:
// the third of C is "3", its minor seventh "b7". When that degree reads as
// another note of the chord (the F# of "Dm7/F#", whose "3" is F), it's the
// note name.
function bassDegree(root: string, type: string, bass: string): string {
  const ivl = interval(distance(root, bass));
  if (ivl.empty) return bass;
  const acc = ivl.alt < 0 ? "b".repeat(-ivl.alt) : "#".repeat(ivl.alt);
  const degree = acc + ivl.num;
  return bassNote(root, type, degree) === bass ? degree : bass;
}

/**
 * Convert a list of chord symbols to roman numerals relative to the given
 * tonic. The chord type is kept as written, and the numeral is always
 * uppercase ("IIm7", not "ii7"). The bass of a slash chord is a degree of the
 * major scale of the chord root: "C/E" is "I/3" and "Dm7/F" is "IIm7/b3" in C,
 * so the numeral transposes to another key. A bass that clashes with the
 * chord's own third, fifth, sixth or seventh, like "Dm7/F#", keeps its note
 * name ("IIm7/F#"). A chord that can't be parsed is returned unchanged.
 *
 * @param tonic - the tonic of the key, like "C"
 * @param chords - chord symbols, like ["Dm7", "G7"]
 * @example
 * Progression.toRomanNumerals("C", ["CMaj7", "Dm7", "G7"]); // => ["IMaj7", "IIm7", "V7"]
 * Progression.toRomanNumerals("C", ["Am", "Bb7"]); // => ["VIm", "bVII7"]
 * Progression.toRomanNumerals("C", ["C/E", "G7/B"]); // => ["I/3", "V7/3"]
 */
export function toRomanNumerals(
  tonic: NoteLiteral,
  chords: string[],
): string[] {
  if (!Array.isArray(chords)) return [];
  return chords.map((chord) => {
    const [note, chordType, bass] = tokenize(chord);
    const intervalName = distance(tonic, note);
    const roman = romanNumeral(interval(intervalName));
    return roman.name
      ? roman.name +
          chordType +
          (bass ? "/" + bassDegree(note, chordType, bass) : "")
      : typeof chord === "string"
        ? chord
        : "";
  });
}

export { find, fromPattern, patterns } from "./patterns";
export { keyAreas, keys } from "./keys";
export type { KeyArea, KeyChord, KeysOptions } from "./keys";
export type {
  FindOptions,
  Pattern,
  PatternFamily,
  PatternLike,
  PatternMatch,
  PatternOptions,
} from "./patterns";

/** @deprecated Use the named exports instead. */
export default { fromRomanNumerals, toRomanNumerals };
