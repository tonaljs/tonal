import { getChord } from "@tonaljs/chord";
import { all as allChordTypes, get as getChordType } from "@tonaljs/chord-type";
import { interval } from "@tonaljs/pitch-interval";

// A listed chord type, or a listed type plus alterations, like "7(b9)".
// "N.C." (no chord) is a chord symbol, not a chord type.
export function chordType(name: string) {
  const listed = getChordType(name);
  if (!listed.empty) return listed;
  const chord = getChord(name);
  return chord.type === "no chord" ? listed : chord;
}

export const isChordType = (name: string) =>
  name === "" || !chordType(name).empty;

// A lowercase numeral makes the third of the chord type minor and keeps the
// rest, when that chord exists, listed ("m7", "m7b5") or composed ("m7(b9)").
// The minor form is found by intervals, so every spelling of a chord type
// gives the same chord ("iimaj7" and "iiMaj7" are both minor-major sevenths).
// An augmented chord type keeps its spelling, like a diminished one.
export function chordTypeOf(major: boolean, name: string): string {
  if (major) return name;
  const type = chordType(name);
  if (type.quality === "Augmented") return name;
  const intervals = minorIntervals(type.intervals);
  if (!intervals) return name;

  if (type.quality === "Major") {
    const minor = allChordTypes().find((t) =>
      sameIntervals(t.intervals, intervals),
    );
    if (minor) {
      // keep the spelling of the chord type when it has a minor name, or
      // when it's composed and "m" + name is that chord ("m(add9)")
      const spelled = "m" + name;
      const keep =
        minor.aliases.includes(spelled) ||
        (getChordType(name).empty &&
          sameIntervals(chordType(spelled).intervals, intervals));
      return keep ? spelled : minor.aliases[0];
    }
  }

  // A minor form that isn't listed ("m7b9", "m7b5b9"), or the minor form of
  // a chord type without a third ("m11"): "m" + a spelling of the chord type,
  // the one written if it works
  const spellings = [name, ...type.aliases].map((spelling) => "m" + spelling);
  const minor = spellings.find((spelling) =>
    sameIntervals(chordType(spelling).intervals, intervals),
  );
  return minor ?? name;
}

// The intervals of the minor form of a chord type: the major third made
// minor, or a minor third added to a chord type without a third. Undefined
// when there's no minor form: the chord type already has a minor third, or
// the minor third would double another note (the #9 of "7#9").
function minorIntervals(intervals: string[]): string[] | undefined {
  if (intervals.includes("3m")) return undefined;
  const minor = intervals.includes("3M")
    ? intervals.map((ivl) => (ivl === "3M" ? "3m" : ivl))
    : [...intervals, "3m"];
  const chromas = new Set(minor.map((ivl) => interval(ivl).chroma));
  return chromas.size === minor.length ? minor : undefined;
}

const sameIntervals = (a: string[], b: string[]) =>
  a.length === b.length && a.every((ivl) => b.includes(ivl));
