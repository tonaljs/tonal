// The roadmap of a song: its form as played, the key of each chord and the
// key areas (Progression.keys and keyAreas, chords in time), the named
// progressions in it (Progression.find over the catalogue) and the numerals
// of each chord in its own key. Pure functions, so a script can run them over
// whole playlists.
import { Chart, Chord, Note, Progression, Time } from "tonal";

type Fraction = [number, number];

/** A chord of the played form, with what the roadmap reads in it. */
export type RoadmapChord = {
  value: string;
  start: Fraction;
  duration: Fraction;
  /** the bar of the played form it starts in (an index of `bars`) */
  bar: number;
  /** N.C., or a symbol that isn't a chord */
  rest: boolean;
  /** its key ("" before the first chord) */
  key: string;
  /** its numeral in that key */
  numeral: string;
  /** a pivot chord: the other key it's in, and its numeral there */
  pivot?: { key: string; numeral: string };
};

/** A bar of the played form. */
export type RoadmapBar = {
  /** the written bar (an index of `chart.bars`) */
  written: number;
  start: Fraction;
  duration: Fraction;
  /** the section it starts, if any */
  section?: string;
  /** the ending, the pass and the chorus (from Chart.unroll) */
  ending?: number;
  pass: number;
  chorus: number;
  /** the indexes of its chords in `chords` */
  chords: number[];
};

/** A named progression: a catalogue pattern found in the chords. */
export type Brick = {
  name: string;
  family: string;
  tonic: string;
  /** the first chord (an index of `chords`) and how many chords it spans */
  start: number;
  length: number;
};

export type Area = Progression.KeyArea & {
  /** how long it lasts, in quarter notes */
  quarters: number;
};

export type Roadmap = {
  bars: RoadmapBar[];
  chords: RoadmapChord[];
  areas: Area[];
  bricks: Brick[];
  /** the key the song spends most time in */
  reference: string;
  /** what to check: the chart's problems (the reader's too), one-chord areas */
  problems: string[];
  /** the form couldn't be played (the chart has problems): the written bars, once */
  written: boolean;
};

const num = (f: Fraction | number) => Time.toNumber(f) ?? 0;

// a chart that can't be played: its written bars in order, once
function writtenChords(chart: Chart.Chart): {
  bars: RoadmapBar[];
  chords: Chart.PlayedChord[];
} {
  const bars: RoadmapBar[] = [];
  const chords: Chart.PlayedChord[] = [];
  let start: Fraction = [0, 1];
  chart.bars.forEach((bar, written) => {
    const [n, d] = String(bar.meter ?? "4/4")
      .split("/")
      .map(Number);
    const duration: Fraction = [4 * (n || 4), d || 4];
    bars.push({
      written,
      start,
      duration,
      section: bar.section,
      pass: 1,
      chorus: 1,
      chords: [],
    });
    for (const c of bar.chords) {
      chords.push({
        value: c.value,
        start: Time.add(start, c.at) as Fraction,
        duration: [0, 1],
        bar: written,
        ...(c.rest ? { rest: true as const } : {}),
      } as Chart.PlayedChord);
    }
    start = Time.add(start, duration) as Fraction;
  });
  // each chord lasts until the next one
  chords.forEach((c, i) => {
    const end = chords[i + 1]?.start ?? start;
    c.duration = Time.sub(end, c.start) as Fraction;
  });
  return { bars, chords };
}

const tonicOf = (key: string) => key.split(" ")[0] ?? "";
const numeralIn = (key: string, value: string) =>
  key ? (Progression.toRomanNumerals(tonicOf(key), [value])[0] ?? "") : "";

/**
 * The named progressions of a list of chords: every catalogue pattern found,
 * then the longest first (by catalogue order when as long) that doesn't
 * overlap the ones already taken.
 */
export function bricks(values: string[]): Brick[] {
  const found: (Brick & { rank: number })[] = [];
  Progression.patterns().forEach((p, rank) => {
    for (const m of Progression.find(values, p.name)) {
      found.push({
        name: p.name,
        family: p.family,
        tonic: m.tonic,
        start: m.start,
        length: m.length,
        rank,
      });
    }
  });
  found.sort(
    (a, b) => b.length - a.length || a.rank - b.rank || a.start - b.start,
  );
  const taken = new Array<boolean>(values.length).fill(false);
  const result: Brick[] = [];
  for (const b of found) {
    const span = taken.slice(b.start, b.start + b.length);
    if (span.some(Boolean)) continue;
    for (let i = b.start; i < b.start + b.length; i++) taken[i] = true;
    const { rank, ...brick } = b;
    result.push(brick);
  }
  return result.sort((a, b) => a.start - b.start);
}

/**
 * The roadmap of a chart. `bricks: false` leaves out the named progressions
 * (the slow part: a search for each pattern of the catalogue), for a
 * playlist overview.
 */
export function roadmap(
  chart: Chart.Chart,
  options?: { bricks?: boolean },
): Roadmap {
  // Chart.problems has the reader's problems (chart.problems) and the form's
  const problems = [...Chart.problems(chart)];
  let played = Chart.chords(chart);
  let bars: RoadmapBar[];
  let written = false;
  if (played.length || !chart.bars.length) {
    bars = Chart.unroll(chart).map((b) => ({
      written: b.bar,
      start: b.start as Fraction,
      duration: b.duration as Fraction,
      section: b.sectionBar === 0 ? b.section : undefined,
      ending: b.ending,
      pass: b.pass,
      chorus: b.chorus,
      chords: [],
    }));
  } else {
    // the form can't be played: read the written bars, once
    ({ bars, chords: played } = writtenChords(chart));
    written = true;
  }

  const keys = Progression.keys(played);
  const areas = Progression.keyAreas(played);
  const chords: RoadmapChord[] = played.map((c, i) => {
    const chord = Chord.get(c.value);
    const rest = !!c.rest || chord.empty || !chord.tonic;
    return {
      value: c.value,
      start: c.start as Fraction,
      duration: c.duration as Fraction,
      bar: c.bar,
      rest,
      key: keys[i] ?? "",
      numeral: rest ? "" : numeralIn(keys[i] ?? "", c.value),
    };
  });
  chords.forEach((c, i) => bars[c.bar]?.chords.push(i));

  // pivot chords: in two areas
  for (const a of areas) {
    for (let i = a.start; i < a.end; i++) {
      const c = chords[i];
      if (c && !c.rest && a.key !== c.key)
        c.pivot = { key: a.key, numeral: numeralIn(a.key, c.value) };
    }
  }

  // how long each area lasts, and the key the song spends most time in
  const withTime: Area[] = areas.map((a) => ({
    ...a,
    quarters: chords
      .slice(a.start, a.end)
      .reduce((t, c) => t + num(c.duration), 0),
  }));
  const time = new Map<string, number>();
  for (const c of chords)
    if (c.key) time.set(c.key, (time.get(c.key) ?? 0) + num(c.duration));
  const reference = [...time].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";

  // what to check
  for (const a of areas) {
    const inside = chords.slice(a.start, a.end).filter((c) => !c.rest);
    if (inside.length === 1 && !inside[0].pivot)
      problems.push(
        `a key area of one chord: ${inside[0].value} in ${a.key} (bar ${(bars[inside[0].bar]?.written ?? 0) + 1})`,
      );
  }

  return {
    bars,
    chords,
    areas: withTime,
    bricks: options?.bricks === false ? [] : bricks(played.map((c) => c.value)),
    reference,
    problems,
    written,
  };
}

/** "C major" and "C" (or "A minor" and "A-") are the same key. */
export function sameKey(a: string, b: string): boolean {
  const [ta, ma] = a.split(" ");
  const [tb, mb] = b.split(" ");
  return !!ta && Note.chroma(ta) === Note.chroma(tb) && ma === mb;
}

/** A short name: "Bb" for Bb major, "G-" for G minor. */
export const shortKey = (key: string) =>
  key.replace(" major", "").replace(" minor", "-");

/**
 * A color for each key: keys a fifth apart (the usual modulations) are far
 * apart in hue (150°), and a minor key is darker than its major.
 */
export function keyColor(key: string, alpha = 1): string {
  const [tonic, mode] = key.split(" ");
  const chroma = Note.chroma(tonic ?? "");
  if (!Number.isFinite(chroma)) return `hsl(0 0% 50% / ${alpha})`;
  const fifths = (chroma * 7) % 12;
  const hue = (fifths * 150) % 360;
  return mode === "minor"
    ? `hsl(${hue} 60% 52% / ${alpha})`
    : `hsl(${hue} 80% 62% / ${alpha})`;
}
