import { type BeatMap, tempos as beatMapTempos } from "@tonaljs/beat-map";
import { type Chart, unroll } from "@tonaljs/chart";
import type { Fraction, TimeValue } from "@tonaljs/time";
import {
  frac,
  isNumber,
  nearestIndex,
  range,
  ratio,
  rint,
  roundAt,
  truncAt,
} from "./shared";

/** A note to tokenize: a tonal event with a MIDI number as `value` */
export type RemiNote = {
  /** A MIDI note number, 0 to 127 */
  value: number;
  /** In quarter notes from the start */
  start: TimeValue;
  /** In quarter notes */
  duration: TimeValue;
  /** 1 to 127. Default 100. */
  velocity?: number;
  /** The instrument, 0 to 127. Default 0. */
  program?: number;
  /** 0 to 15; 9 is drums. Default 0. */
  channel?: number;
  /** Notes of different tracks are different MidiTok tracks. Default 0. */
  track?: number;
  /** A note that never ended (`MidiFile.events`): left out, as MidiTok does */
  unclosed?: boolean;
};

/** A decoded note: positions in quarter notes */
export type RemiDecodedNote = {
  value: number;
  start: Fraction;
  duration: Fraction;
  velocity: number;
  program: number;
  /** 9 for drums, else 0 */
  channel: number;
  /** The index of its sequence (or, in one stream, of its program in order of appearance) */
  track: number;
};

export type RemiDecoded = {
  notes: RemiDecodedNote[];
  /** The time signatures, `{ value: "3/4", start }` */
  meters: { value: string; start: Fraction }[];
  /** The tempos, quarter notes a minute */
  tempos: { start: Fraction; qpm: number }[];
};

/**
 * MidiTok's config, with its names: the options used here are typed, the
 * others kept as they are (MidiTok reads them back).
 */
export type RemiConfig = {
  pitch_range: [number, number];
  drums_pitch_range: [number, number];
  beat_res: Record<string, number>;
  beat_res_rest: Record<string, number>;
  num_velocities: number;
  special_tokens: string[];
  use_velocities: boolean;
  use_note_duration_programs: number[];
  use_rests: boolean;
  use_tempos: boolean;
  use_time_signatures: boolean;
  use_programs: boolean;
  use_pitchdrum_tokens: boolean;
  default_note_duration: number;
  programs: number[];
  one_token_stream_for_programs: boolean;
  remove_duplicated_notes: boolean;
  num_tempos: number;
  tempo_range: [number, number];
  log_tempos: boolean;
  delete_equal_successive_tempo_changes: boolean;
  delete_equal_successive_time_sig_changes: boolean;
  /** `[denominator, numerators]`, in the order of the vocabulary */
  time_signature_range: [number, number[]][];
  additional_params: {
    max_bar_embedding?: number | null;
    use_bar_end_tokens?: boolean;
    add_trailing_bars?: boolean;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

/**
 * A REMI tokenizer: MidiTok's config (with `time_signature_range` as a list
 * of `[denominator, numerators]`, in its order), the MidiTok version whose
 * vocabulary it follows, and the vocabulary (a token's index is its id).
 * `empty` when the config can't be used, and `problems` say why.
 */
export type RemiTokenizer = {
  empty: boolean;
  problems: string[];
  version: string;
  config: RemiConfig;
  vocab: string[];
};

/** The options of `encode` */
export type RemiOptions = {
  /**
   * The time signatures, `{ value: "3/4", start }` (as `decode` gives them).
   * Used instead of `chart` when given.
   */
  meters?: { value: string; start: TimeValue }[];
  /** The bars: a time signature where the meter of its played bars changes */
  chart?: Chart;
  /** The tempos: one where each tempo of the map starts */
  beatMap?: BeatMap;
};

const VERSION = "3.1.1";

const PROGRAMS = [...range(0, 127), -1];

/** MidiTok 3.1.1's defaults, as it saves them */
const DEFAULTS: RemiConfig = {
  pitch_range: [21, 109],
  beat_res: { "0_4": 8, "4_12": 4 },
  num_velocities: 32,
  remove_duplicated_notes: false,
  encode_ids_split: "bar",
  special_tokens: ["PAD_None", "BOS_None", "EOS_None", "MASK_None"],
  use_velocities: true,
  use_note_duration_programs: PROGRAMS,
  use_chords: false,
  use_rests: false,
  use_tempos: false,
  use_time_signatures: true,
  use_key_signatures: false,
  use_sustain_pedals: false,
  use_pitch_bends: false,
  use_control_changes: false,
  control_change_numbers: [
    0, 1, 2, 4, 5, 6, 7, 8, 10, 11, 32, 33, 34, 36, 37, 38, 39, 40, 42, 43, 64,
    65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 84, 88, 91, 92, 93,
    94, 95, 96, 97, 100, 101, 120, 121, 122, 123, 124, 125, 126, 127,
  ],
  control_change_n_bins: 32,
  use_programs: false,
  use_pitch_intervals: false,
  use_pitchdrum_tokens: true,
  default_note_duration: 0.5,
  programs: PROGRAMS,
  one_token_stream_for_programs: false,
  program_changes: false,
  beat_res_rest: { "0_1": 8, "1_2": 4, "2_12": 2 },
  chord_maps: {
    min: [0, 3, 7],
    maj: [0, 4, 7],
    dim: [0, 3, 6],
    aug: [0, 4, 8],
    sus2: [0, 2, 7],
    sus4: [0, 5, 7],
    "7dom": [0, 4, 7, 10],
    "7min": [0, 3, 7, 10],
    "7maj": [0, 4, 7, 11],
    "7halfdim": [0, 3, 6, 10],
    "7dim": [0, 3, 6, 9],
    "7aug": [0, 4, 8, 11],
    "9maj": [0, 4, 7, 10, 14],
    "9min": [0, 4, 7, 10, 13],
  },
  chord_tokens_with_root_note: false,
  chord_unknown: null,
  num_tempos: 32,
  tempo_range: [40, 250],
  log_tempos: false,
  delete_equal_successive_tempo_changes: false,
  time_signature_range: [
    [8, [3, 12, 6]],
    [4, [5, 6, 3, 2, 1, 4]],
  ],
  delete_equal_successive_time_sig_changes: false,
  sustain_pedal_duration: false,
  pitch_bend_range: [-8192, 8191, 32],
  max_pitch_interval: 16,
  pitch_intervals_max_time_dist: 1,
  drums_pitch_range: [27, 88],
  ac_polyphony_track: false,
  ac_polyphony_bar: false,
  ac_polyphony_min: 1,
  ac_polyphony_max: 6,
  ac_pitch_class_bar: false,
  ac_note_density_track: false,
  ac_note_density_track_min: 0,
  ac_note_density_track_max: 18,
  ac_note_density_bar: false,
  ac_note_density_bar_max: 18,
  ac_note_duration_bar: false,
  ac_note_duration_track: false,
  ac_repetition_track: false,
  ac_repetition_track_num_bins: 10,
  ac_repetition_track_num_consec_bars: 4,
  additional_params: {
    max_bar_embedding: null,
    use_bar_end_tokens: false,
    add_trailing_bars: false,
  },
};

const UNSUPPORTED = [
  "use_chords",
  "use_sustain_pedals",
  "use_pitch_bends",
  "use_control_changes",
  "use_pitch_intervals",
  "use_key_signatures",
  "program_changes",
];

const EMPTY = (problems: string[]): RemiTokenizer => ({
  empty: true,
  problems,
  version: "",
  // an empty tokenizer has no config
  config: {} as RemiConfig,
  vocab: [],
});

/**
 * A REMI tokenizer from the text of a MidiTok tokenizer file
 * (`tokenizer.json`, what `tokenizer.save(path)` writes), with the vocabulary
 * of the MidiTok version that wrote it (`miditok_version`): before 3.1 the
 * pitch ranges leave out their end, so the ids of a 3.0 tokenizer (Text2midi's)
 * differ from 3.1's. It takes the text, not parsed JSON: the order of the
 * keys of `time_signature_range` decides the vocabulary, and `JSON.parse`
 * sorts keys that are integers. REMI's common options are supported (pitch
 * range, beat resolutions, velocities, durations, time signatures, tempos,
 * rests, programs, drums, duplicated notes removed, `Bar_End`, trailing
 * bars, numbered bars); a file with another tokenization, a trained BPE
 * model, chords, pedals, pitch bends, control changes, pitch intervals, key
 * signatures, program changes or attribute controls gives an empty
 * tokenizer whose `problems` say what.
 *
 * @param text - the text of the tokenizer file
 * @returns the tokenizer (`empty: true` when it can't be used)
 * @example
 * const tokenizer = Remi.fromMidiTok(readFileSync("tokenizer.json", "utf8"));
 * tokenizer.vocab.slice(0, 6);
 * // => ["PAD_None", "BOS_None", "EOS_None", "MASK_None", "Bar_None", "Pitch_21"]
 */
export function fromMidiTok(text: string): RemiTokenizer {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a file's JSON
  let json: any;
  try {
    json = JSON.parse(String(text));
  } catch {
    return EMPTY(["not JSON"]);
  }
  if (!json || typeof json !== "object" || typeof json.config !== "object")
    return EMPTY(["no config: not a MidiTok tokenizer file"]);
  const problems: string[] = [];
  if (json.tokenization !== "REMI")
    problems.push(`tokenization ${json.tokenization}: only REMI`);
  if (json._model !== undefined) problems.push("a trained model (BPE)");
  const version = String(json.miditok_version ?? VERSION);
  const config: Record<string, unknown> = { ...json.config };
  // time_signature_range in the file's order
  const tsText =
    /"time_signature_range"\s*:\s*\{([^}]*)\}/.exec(String(text))?.[1] ?? "";
  const order = [...tsText.matchAll(/"(\d+)"\s*:/g)].map((m) => m[1]);
  if (json.config.time_signature_range)
    config.time_signature_range = order.map((d) => [
      Number(d),
      json.config.time_signature_range[d],
    ]);
  // what MidiTok before 3.1 didn't save: velocities and durations always on
  const before31 = olderThan(version, 3, 1);
  if (before31) {
    config.use_velocities ??= true;
    config.use_note_duration_programs ??= PROGRAMS;
  }
  for (const key of Object.keys(DEFAULTS)) config[key] ??= DEFAULTS[key];
  config.additional_params = {
    ...DEFAULTS.additional_params,
    ...json.config.additional_params,
  };
  return make(config, version, problems);
}

/**
 * A REMI tokenizer from MidiTok's options (its names, in snake case: `{
 * use_tempos: true, use_programs: true, beat_res: { "0_4": 8, "4_12": 4 } }`),
 * with MidiTok 3.1's defaults for the rest. `time_signature_range` is a list
 * of `[denominator, numerators]`, and `special_tokens` can be written
 * without "_None". `toMidiTok` writes the file MidiTok reads, so a
 * tokenizer made here trains a model in Python.
 *
 * @param options - MidiTok's options
 * @returns the tokenizer
 * @example
 * Remi.config({ use_programs: true, use_tempos: true }).vocab.length; // => 518
 */
export function config(options: Partial<RemiConfig> = {}): RemiTokenizer {
  const c: Record<string, unknown> = { ...DEFAULTS };
  for (const [k, v] of Object.entries(options ?? {}))
    if (v !== undefined) c[k] = v;
  c.additional_params = {
    ...DEFAULTS.additional_params,
    ...(options?.additional_params ?? {}),
  };
  c.special_tokens = (c.special_tokens as string[]).map((t) =>
    t.includes("_") ? t : `${t}_None`,
  );
  if (!Array.isArray(c.time_signature_range))
    return EMPTY(["time_signature_range: a list of [denominator, numerators]"]);
  return make(c, VERSION, []);
}

/**
 * The text of a MidiTok tokenizer file for a tokenizer, for
 * `miditok.REMI(params=path)` in Python.
 *
 * @param tokenizer - the tokenizer
 * @returns the JSON text ("" for an empty tokenizer)
 * @example
 * writeFileSync("tokenizer.json", Remi.toMidiTok(Remi.config()));
 */
export function toMidiTok(tokenizer: RemiTokenizer): string {
  if (!tokenizer || tokenizer.empty) return "";
  const { time_signature_range, ...rest } = tokenizer.config;
  const placeholder = "__TIME_SIGNATURE_RANGE__";
  const text = JSON.stringify(
    {
      config: { ...rest, time_signature_range: placeholder },
      tokenization: "REMI",
      miditok_version: tokenizer.version,
    },
    null,
    4,
  );
  const tsr = (time_signature_range as [number, number[]][])
    .map(([d, beats]) => `"${d}": ${JSON.stringify(beats)}`)
    .join(", ");
  return text.replace(`"${placeholder}"`, `{${tsr}}`);
}

function olderThan(version: string, major: number, minor: number): boolean {
  const [a, b] = version.split(".").map(Number);
  return a < major || (a === major && b < minor);
}

function make(
  config: Record<string, unknown>,
  version: string,
  problems: string[],
): RemiTokenizer {
  for (const k of UNSUPPORTED)
    if (config[k]) problems.push(`unsupported: ${k}`);
  if (
    Object.keys(config).some((k) => k.startsWith("ac_") && config[k] === true)
  )
    problems.push("unsupported: attribute controls");
  if (problems.length) return EMPTY(problems);
  const tokenizer: RemiTokenizer = {
    empty: false,
    problems: [],
    version,
    // complete: the defaults fill what the options don't say
    config: config as RemiConfig,
    vocab: [],
  };
  const d = derive(tokenizer);
  if (!d) return EMPTY(["invalid config"]);
  tokenizer.vocab = d.vocab;
  return tokenizer;
}

// ---------------------------------------------------------------------------
// What the config implies (MidiTok's tokenizer attributes)

type Dur = [number, number, number]; // beats, positions, resolution

type Derived = ReturnType<typeof build>;

const cache = new WeakMap<RemiTokenizer, Derived>();

function derive(t: RemiTokenizer): Derived | null {
  let d = cache.get(t);
  if (!d) {
    try {
      d = build(t);
    } catch {
      return null;
    }
    cache.set(t, d);
  }
  return d;
}

function build(t: RemiTokenizer) {
  const c = t.config;
  const before31 = olderThan(t.version, 3, 1);
  // inclusive ranges
  const pitchRange: [number, number] = [
    c.pitch_range[0],
    c.pitch_range[1] - (before31 ? 1 : 0),
  ];
  const drumRange: [number, number] = [
    c.drums_pitch_range[0],
    c.drums_pitch_range[1] - (before31 ? 1 : 0),
  ];
  const ranges = (o: Record<string, number>) =>
    Object.entries(o).map(
      ([k, res]) =>
        [k.split("_").map(Number) as [number, number], res] as const,
    );
  const beatRes = ranges(c.beat_res);
  const maxPos = Math.max(...beatRes.map(([, r]) => r));
  const timeSigs: [number, number][] = c.use_time_signatures
    ? (c.time_signature_range as [number, number[]][]).flatMap(([den, nums]) =>
        nums.map((n) => [n, den] as [number, number]),
      )
    : [[4, 4]];
  const timeValues = (r: ReturnType<typeof ranges>): Dur[] => {
    const out: Dur[] = [];
    for (const [[a, b], res] of r)
      for (let beat = a; beat < b; beat++)
        for (let p = 0; p < res; p++) out.push([beat, p, res]);
    // the last one: the end of the range that sorts last
    const last = [...r].sort(([x], [y]) => x[0] - y[0] || x[1] - y[1])[
      r.length - 1
    ];
    out.push([Math.max(...last[0]), 0, last[1]]);
    return out.slice(1);
  };
  const durations = timeValues(beatRes);
  const rests = c.use_rests ? timeValues(ranges(c.beat_res_rest)) : [];
  const velocities: number[] = c.use_velocities
    ? range(1, c.num_velocities).map((i) =>
        Math.trunc(i * (127 / c.num_velocities)),
      )
    : [];
  let temposQpm: number[] = [];
  let temposMspq: number[] = [];
  if (c.use_tempos) {
    const [lo, hi] = c.tempo_range;
    const n = c.num_tempos;
    const raw = c.log_tempos ? geomspace(lo, hi, n) : linspace(lo, hi, n);
    temposQpm = raw.map((x) => rint(x * 100) / 100);
    temposMspq = temposQpm.map((q) => 60000000 / q).sort((a, b) => a - b);
  }
  const defaultTempo = temposQpm.length
    ? temposQpm.reduce((best, x) =>
        Math.abs(x - 120) < Math.abs(best - 120) ? x : best,
      )
    : 120;
  const bars = c.additional_params ?? {};
  const durText = (x: Dur) => x.join(".");
  const vocab: string[] = [...c.special_tokens];
  vocab.push(
    ...(bars.max_bar_embedding != null
      ? range(0, bars.max_bar_embedding - 1).map((i) => `Bar_${i}`)
      : ["Bar_None"]),
  );
  if (bars.use_bar_end_tokens) vocab.push("Bar_End");
  vocab.push(...range(...pitchRange).map((p) => `Pitch_${p}`));
  vocab.push(...velocities.map((v) => `Velocity_${v}`));
  vocab.push(...durations.map((x) => `Duration_${durText(x)}`));
  const maxBeats = Math.max(...timeSigs.map(([n]) => n));
  vocab.push(...range(0, maxPos * maxBeats - 1).map((i) => `Position_${i}`));
  if (c.use_pitchdrum_tokens)
    vocab.push(...range(...drumRange).map((p) => `PitchDrum_${p}`));
  vocab.push(...rests.map((r) => `Rest_${durText(r)}`));
  if (c.use_tempos) vocab.push(...temposQpm.map((q) => `Tempo_${pyFloat(q)}`));
  if (c.use_programs)
    vocab.push(...(c.programs as number[]).map((p) => `Program_${p}`));
  if (c.use_time_signatures)
    vocab.push(...timeSigs.map(([n, den]) => `TimeSig_${n}/${den}`));

  const ticksOf = (values: Dur[]) => {
    const memo = new Map<number, number[]>();
    return (tpb: number) => {
      let a = memo.get(tpb);
      if (!a)
        memo.set(
          tpb,
          (a = values.map(([b, p, r]) => Math.floor(((b * r + p) * tpb) / r))),
        );
      return a;
    };
  };
  const maxDenom = Math.max(...timeSigs.map(([, den]) => den));
  return {
    c,
    vocab,
    ids: new Map(vocab.map((tok, i) => [tok, i])),
    pitchRange,
    drumRange,
    maxPos,
    timeSigs,
    durations,
    rests,
    durIndex: new Map(durations.map((x, i) => [durText(x), i])),
    restIndex: new Map(rests.map((x, i) => [durText(x), i])),
    velocities,
    temposMspq,
    defaultTempo,
    durationTicks: ticksOf(durations),
    restTicks: ticksOf(rests),
    oneStream: !!(c.use_programs && c.one_token_stream_for_programs),
    timeDivision: maxPos * Math.floor(maxDenom / 4),
    tpbPerTs: (den: number) => maxPos * Math.floor(maxDenom / den),
    useDuration: new Set<number>(c.use_note_duration_programs),
    programs: new Set<number>(c.programs),
    durText,
  };
}

/** Python's str() of a float */
function pyFloat(x: number): string {
  return Number.isInteger(x) ? `${x}.0` : `${x}`;
}

function linspace(a: number, b: number, n: number): number[] {
  const step = (b - a) / (n - 1);
  return range(0, n - 1).map((i) => (i === n - 1 ? b : i * step + a));
}

function geomspace(a: number, b: number, n: number): number[] {
  return linspace(Math.log10(a), Math.log10(b), n).map((x, i) =>
    i === 0 ? a : i === n - 1 ? b : 10 ** x,
  );
}

// ---------------------------------------------------------------------------
// The score MidiTok tokenizes: tracks of notes in ticks

type SNote = {
  time: number;
  duration: number;
  pitch: number;
  velocity: number;
};
type STrack = { program: number; isDrum: boolean; notes: SNote[] };
type Meter = { time: number; numerator: number; denominator: number };
type Tempo = { time: number; mspq: number };

const ticksPerBeat = (denominator: number, tpq: number) =>
  denominator === 4 ? tpq : Math.trunc(tpq * (4 / denominator));

type MeterAt = { start: Fraction; numerator: number; denominator: number };

/** "3/4" or "3+2+2/8" as a numerator and a denominator */
function parseMeter(value: unknown) {
  const m = /^(\d+(?:\+\d+)*)\/(\d+)$/.exec(String(value).trim());
  if (!m) return null;
  const numerator = m[1].split("+").reduce((a, b) => a + Number(b), 0);
  return { numerator, denominator: Number(m[2]) };
}

/** The meters given, or the meter changes of a chart's played bars */
function metersOf(options: RemiOptions): MeterAt[] {
  const out: MeterAt[] = [];
  if (Array.isArray(options.meters)) {
    for (const x of options.meters) {
      const m = parseMeter(x?.value);
      const start = frac(x?.start);
      if (m && start && start[0] >= 0) out.push({ start, ...m });
    }
    // by start, in the order given
    return out
      .map((m, i) => ({ m, i }))
      .sort(
        (a, b) =>
          a.m.start[0] * b.m.start[1] - b.m.start[0] * a.m.start[1] ||
          a.i - b.i,
      )
      .map((x) => x.m);
  }
  if (!options.chart) return out;
  let last = "";
  for (const bar of unroll(options.chart)) {
    if (bar.meter === last) continue;
    last = bar.meter;
    const m = parseMeter(bar.meter);
    if (m) out.push({ start: bar.start, ...m });
  }
  return out;
}

/**
 * MidiTok's preprocessing (`preprocess_score`) from tonal values: the notes
 * on the tokenizer's grid (as symusic resamples a file), time signatures
 * moved to bar lines, notes out of range dropped, velocities, durations and
 * tempos to their nearest values.
 */
function preprocess(
  d: Derived,
  notes: RemiNote[],
  options: RemiOptions,
): {
  tpq: number;
  tracks: STrack[];
  meters: Meter[];
  tempos: Tempo[];
  end: number;
} {
  const c = d.c;
  // time signatures and the ticks per quarter they ask for
  let meters = metersOf(options);
  let tpq: number;
  if (c.use_time_signatures) {
    meters = meters.filter((m) =>
      d.timeSigs.some(([n, den]) => n === m.numerator && den === m.denominator),
    );
    if (!meters.length || meters[0].start[0] !== 0)
      meters.unshift({ start: [0, 1], numerator: 4, denominator: 4 });
    tpq = Math.trunc(
      (d.maxPos * Math.max(...meters.map((m) => m.denominator))) / 4,
    );
  } else {
    meters = [{ start: [0, 1], numerator: 4, denominator: 4 }];
    tpq = d.maxPos;
  }
  let ts: Meter[] = meters.map((m) => ({
    time: truncAt(m.start, tpq),
    numerator: m.numerator,
    denominator: m.denominator,
  }));
  let tempos: Tempo[] = [];
  if (options.beatMap)
    for (const t of beatMapTempos(options.beatMap)) {
      const p = frac(t.position);
      if (p && p[0] >= 0 && t.qpm > 0)
        tempos.push({ time: roundAt(p, tpq), mspq: 60000000 / t.qpm });
    }

  // tracks: one for each track, channel and program, in that order
  const groups = new Map<string, { key: number[]; track: STrack }>();
  for (const n of Array.isArray(notes) ? notes : []) {
    if (!n || n.unclosed) continue;
    const value = n.value;
    const start = frac(n.start);
    const duration = frac(n.duration);
    if (!Number.isInteger(value) || value < 0 || value > 127) continue;
    if (!start || !duration || start[0] < 0 || duration[0] < 0) continue;
    const channel = isNumber(n.channel) ? n.channel : 0;
    const program = isNumber(n.program) ? n.program : 0;
    const track = isNumber(n.track) ? n.track : 0;
    const key = [track, channel, program];
    const k = key.join(",");
    let g = groups.get(k);
    if (!g)
      groups.set(
        k,
        (g = { key, track: { program, isDrum: channel === 9, notes: [] } }),
      );
    g.track.notes.push({
      time: roundAt(start, tpq),
      duration: Math.max(roundAt(duration, tpq), 1),
      pitch: value,
      velocity: isNumber(n.velocity)
        ? Math.min(127, Math.max(1, Math.round(n.velocity)))
        : 100,
    });
  }
  let tracks = [...groups.values()]
    .sort(
      (a, b) =>
        a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2],
    )
    .map((g) => ({
      ...g.track,
      // the order given, by start
      notes: g.track.notes
        .map((n, i) => ({ n, i }))
        .sort((a, b) => a.n.time - b.n.time || a.i - b.i)
        .map((x) => x.n),
    }));

  if (c.use_time_signatures && ts.length) ts = preprocessMeters(ts, tpq, c);
  let end = 0;
  for (const t of tracks)
    for (const n of t.notes) end = Math.max(end, n.time + n.duration);
  for (const x of [...ts, ...tempos]) end = Math.max(end, x.time);

  const sections = ticksPerBeatSections(ts, tpq, end, c.use_time_signatures);
  const denominators = new Set(ts.map((m) => m.denominator));
  const resampling =
    c.use_time_signatures && denominators.size > 1
      ? resamplingFactors(ts, tpq, end, d.maxPos)
      : null;

  if (d.oneStream) tracks = mergePrograms(tracks);
  const out: STrack[] = [];
  for (const t of tracks) {
    const program = t.isDrum ? -1 : t.program;
    if (!t.notes.length || (c.use_programs && !d.programs.has(program)))
      continue;
    const [lo, hi] =
      t.isDrum && c.use_pitchdrum_tokens ? d.drumRange : d.pitchRange;
    let kept = t.notes.filter((n) => n.pitch >= lo && n.pitch <= hi);
    if (!kept.length) continue;
    if (c.use_velocities)
      for (const n of kept)
        n.velocity = d.velocities[nearestIndex(d.velocities, n.velocity)];
    if (resampling) toGrid(kept, resampling);
    if (d.useDuration.has(program)) adjustDurations(kept, sections, d);
    if (c.remove_duplicated_notes) {
      kept = [...kept].sort(
        (a, b) =>
          a.time - b.time ||
          a.pitch - b.pitch ||
          a.duration - b.duration ||
          a.velocity - b.velocity,
      );
      kept = kept.filter(
        (n, i) =>
          i === 0 ||
          n.time !== kept[i - 1].time ||
          n.pitch !== kept[i - 1].pitch,
      );
    }
    out.push({ ...t, notes: kept });
  }
  if (c.use_tempos) tempos = preprocessTempos(tempos, d, resampling);
  return { tpq, tracks: out, meters: ts, tempos, end };
}

/** MidiTok's _preprocess_time_signatures: a meter that changes mid-bar waits for the next bar */
function preprocessMeters(ts: Meter[], tpq: number, c: RemiConfig): Meter[] {
  const perBar = (m: Meter) => ticksPerBeat(m.denominator, tpq) * m.numerator;
  const same = (a: Meter, b: Meter) =>
    a.numerator === b.numerator && a.denominator === b.denominator;
  const s = ts.map((m) => ({ ...m }));
  let i = 0;
  let tpBar = perBar(s[0]);
  let previous = 0;
  while (i < s.length) {
    if (i >= 1 && same(s[i], s[i - 1])) {
      s.splice(i, 1);
      continue;
    }
    if (i >= 1 && s[i].time < s[i - 1].time) s[i].time = s[i - 1].time;
    const diff = s[i].time - previous;
    const bars = Math.floor(diff / tpBar);
    if (diff - bars * tpBar > 0) s[i].time = previous + (bars + 1) * tpBar;
    tpBar = perBar(s[i]);
    previous = s[i].time;
    if (i >= 1 && s[i].time === s[i - 1].time) {
      s.splice(i - 1, 1);
      if (i >= 2 && same(s[i - 1], s[i - 2])) {
        s.splice(i - 1, 1);
        tpBar = perBar(s[i - 2]);
        previous = s[i - 2].time;
        i -= 1;
      }
      continue;
    }
    i += 1;
  }
  const fourFour = { time: 0, numerator: 4, denominator: 4 };
  if (!s.length) return [fourFour];
  if (
    c.delete_equal_successive_time_sig_changes &&
    s[0].numerator === 4 &&
    s[0].denominator === 4
  )
    s[0].time = 0;
  else if (s[0].time !== 0) s.unshift(fourFour);
  return s;
}

/** [end tick, ticks per beat] sections (MidiTok's get_score_ticks_per_beat) */
function ticksPerBeatSections(
  ts: Meter[],
  tpq: number,
  end: number,
  useMeters: boolean,
): [number, number][] {
  if (!useMeters || !ts.length) return [[end, tpq]];
  const out: [number, number][] = ts.map((m, i) => [
    i + 1 < ts.length ? ts[i + 1].time : end + 1,
    ticksPerBeat(m.denominator, tpq),
  ]);
  return joinSections(out);
}

/** [end tick, ticks per step] sections, when denominators mix */
function resamplingFactors(
  ts: Meter[],
  tpq: number,
  end: number,
  maxPos: number,
): [number, number][] {
  const out: [number, number][] = ts.map((m, i) => [
    i + 1 < ts.length ? ts[i + 1].time : end + 1,
    Math.floor(tpq / (maxPos * (m.denominator / 4))),
  ]);
  return joinSections(out);
}

function joinSections(s: [number, number][]): [number, number][] {
  for (let i = s.length - 1; i > 0; i--)
    if (s[i][1] === s[i - 1][1]) {
      s[i - 1][0] = s[i][0];
      s.splice(i, 1);
    }
  return s;
}

/** Times (sorted) to the grid of their section, half to even */
function toGrid(items: { time: number }[], factors: [number, number][]) {
  let gridStart = 0;
  let i = 0;
  for (let s = 0; s < factors.length; s++) {
    const [endTick, step] = factors[s];
    const last = s === factors.length - 1;
    while (i < items.length && (last || items[i].time < endTick)) {
      if (step !== 1)
        items[i].time =
          rint((items[i].time - gridStart) / step) * step + gridStart;
      i++;
    }
    gridStart = endTick;
  }
}

function adjustDurations(
  notes: SNote[],
  sections: [number, number][],
  d: Derived,
) {
  // a note's section: the first whose end is after it, found on the sorted
  // notes as MidiTok does (np.argmax, 0 when none)
  let first = 0;
  const lastTime = notes[notes.length - 1].time;
  for (let s = 0; s < sections.length; s++) {
    const [endTick, tpb] = sections[s];
    let lastIdx: number | null = null;
    if (s + 1 < sections.length && endTick <= lastTime) {
      let k = 0;
      for (let i = first; i < notes.length; i++)
        if (notes[i].time >= endTick) {
          k = i - first;
          break;
        }
      lastIdx = first + k;
    }
    const bins = d.durationTicks(tpb);
    for (let i = first; i < (lastIdx ?? notes.length); i++)
      notes[i].duration = bins[nearestIndex(bins, notes[i].duration)];
    if (lastIdx === null) break;
    first = lastIdx;
  }
}

function preprocessTempos(
  tempos: Tempo[],
  d: Derived,
  resampling: [number, number][] | null,
): Tempo[] {
  const c = d.c;
  const def = Math.trunc(60000000 / d.defaultTempo);
  if (!tempos.length) return [{ time: 0, mspq: def }];
  let t = tempos.map((x) => ({
    time: x.time,
    mspq: Math.trunc(d.temposMspq[nearestIndex(d.temposMspq, x.mspq)]),
  }));
  if (resampling) toGrid(t, resampling);
  // the last tempo of each tick
  t = t.filter((x, i) => i + 1 === t.length || t[i + 1].time !== x.time);
  if (c.delete_equal_successive_tempo_changes)
    t = t.filter((x, i) => i === 0 || x.mspq !== t[i - 1].mspq);
  if (
    c.delete_equal_successive_tempo_changes &&
    60000000 / t[0].mspq === d.defaultTempo
  )
    t[0].time = 0;
  else if (t[0].time !== 0)
    t.unshift({ time: 0, mspq: Math.round(60000000 / d.defaultTempo) });
  return t;
}

function mergePrograms(tracks: STrack[]): STrack[] {
  const prog = (t: STrack) => (t.isDrum ? -1 : t.program);
  const groups = new Map<number, number[]>();
  tracks.forEach((t, i) =>
    groups.set(prog(t), [...(groups.get(prog(t)) ?? []), i]),
  );
  const drop = new Set<number>();
  const out = [...tracks];
  for (const idx of groups.values()) {
    // a lone track keeps its order; merged tracks are sorted
    if (idx.length < 2) continue;
    const notes = idx.flatMap((i) => tracks[i].notes);
    notes.sort(
      (a, b) =>
        a.time - b.time ||
        a.duration - b.duration ||
        a.pitch - b.pitch ||
        a.velocity - b.velocity,
    );
    out[idx[0]] = { ...tracks[idx[0]], notes };
    for (const i of idx.slice(1)) drop.add(i);
  }
  return out.filter((_, i) => !drop.has(i));
}

// ---------------------------------------------------------------------------
// encode

type Ev = { type: string; value: string | number; time: number; end: number };

/**
 * REMI tokens of notes, as MidiTok gives them for a file with these notes,
 * meters and tempos. Notes are tonal events `{ value, start, duration,
 * velocity?, program?, channel?, track? }` in quarter notes (`MidiFile.events`
 * gives them); drums are channel 9; `unclosed` notes are left out. The meters
 * are `meters` (`{ value: "3/4", start }`, as `decode` gives them) or the
 * chart's (`MidiFile.chart`), the tempos the beat map's
 * (`MidiFile.beatMap`); without them, 4/4 and MidiTok's default tempo. A
 * chart makes a bar shorter where its meter changes in the middle of a bar,
 * while MidiTok moves the change to the next bar: to get MidiTok's tokens
 * for such a file, give its time signature events as `meters`.
 *
 * It returns a list of sequences: one when the config puts every program in
 * one stream, else one for each track, channel and program, in that order
 * (MidiTok's tracks). Notes that start together keep the order they're
 * given: `MidiFile.events` sorts them by pitch, as MidiTok 3.0 does, while
 * MidiTok 3.1 keeps a file's order (and sorts when it merges the tracks of a
 * program or removes duplicated notes). MidiTok's rules: positions rounded
 * on the tokenizer's grid, a meter that changes mid-bar moved to the next bar,
 * notes out of the pitch range left out, velocities, durations and tempos to
 * the nearest value of the vocabulary.
 *
 * @param tokenizer - the tokenizer
 * @param notes - the notes
 * @param options - `meters` or `chart`, and `beatMap`
 * @returns the sequences of tokens (`[]` for an empty tokenizer)
 * @example
 * const notes = [{ value: 60, start: 0, duration: 1, velocity: 90 }];
 * Remi.encode(Remi.config(), notes);
 * // => [["Bar_None", "TimeSig_4/4", "Position_0", "Pitch_60", "Velocity_91", "Duration_1.0.8"]]
 */
export function encode(
  tokenizer: RemiTokenizer,
  notes: RemiNote[],
  options: RemiOptions = {},
): string[][] {
  const d = tokenizer && !tokenizer.empty ? derive(tokenizer) : null;
  if (!d) return [];
  const c = d.c;
  const s = preprocess(d, notes, options ?? {});
  const global: Ev[] = [];
  if (c.use_time_signatures)
    for (const m of s.meters)
      global.push({
        type: "TimeSig",
        value: `${m.numerator}/${m.denominator}`,
        time: m.time,
        end: m.time,
      });
  if (c.use_tempos)
    for (const t of s.tempos)
      global.push({
        type: "Tempo",
        value: pyFloat(rint((60000000 / t.mspq) * 100) / 100),
        time: t.time,
        end: t.time,
      });
  const sections = ticksPerBeatSections(
    s.meters,
    s.tpq,
    s.end,
    c.use_time_signatures,
  );
  const trackEvents = (t: STrack): Ev[] => {
    const program = t.isDrum ? -1 : t.program;
    const useDuration = d.useDuration.has(program);
    const ev: Ev[] = [];
    for (const n of t.notes) {
      const end = n.time + n.duration;
      if (c.use_programs)
        ev.push({ type: "Program", value: program, time: n.time, end: n.time });
      ev.push({
        type: c.use_pitchdrum_tokens && t.isDrum ? "PitchDrum" : "Pitch",
        value: n.pitch,
        time: n.time,
        end,
      });
      if (c.use_velocities)
        ev.push({ type: "Velocity", value: n.velocity, time: n.time, end: 0 });
      if (useDuration) {
        let k = 0;
        while (k < sections.length - 1 && n.time >= sections[k][0]) k++;
        const i = d.durationTicks(sections[k][1]).indexOf(n.duration);
        ev.push({
          type: "Duration",
          value: d.durText(d.durations[i]),
          time: n.time,
          end: 0,
        });
      }
    }
    return ev;
  };
  const byTime = (a: Ev, b: Ev) => a.time - b.time; // stable
  if (d.oneStream)
    return [
      timeEvents(
        [...global, ...s.tracks.flatMap(trackEvents)].sort(byTime),
        s.tpq,
        d,
      ),
    ];
  if (!s.tracks.length) return [timeEvents([...global].sort(byTime), s.tpq, d)];
  return s.tracks.map((t) =>
    timeEvents([...global, ...trackEvents(t)].sort(byTime), s.tpq, d),
  );
}

/** REMI's Bar, Position and Rest tokens around the sorted events */
function timeEvents(events: Ev[], division: number, d: Derived): string[] {
  const c = d.c;
  const bars = c.additional_params ?? {};
  const out: string[] = [];
  let currentBar = -1;
  let barAtLastTs = 0;
  let previousTick = -1;
  let previousNoteEnd = 0;
  let tickAtLastTs = 0;
  let tickAtBar = 0;
  let ts: [number, number] = [4, 4];
  if (c.use_time_signatures) {
    const first = events.find((e) => e.type === "TimeSig");
    if (first)
      ts = String(first.value).split("/").map(Number) as [number, number];
  }
  let tpBeat = ticksPerBeat(ts[1], division);
  let tpBar = tpBeat * ts[0];
  let tpPos = Math.floor(tpBeat / d.maxPos);
  const units = (a: number, b: number, u: number) => Math.floor((b - a) / u);
  const addBars = (until: number, type: string) => {
    const n = barAtLastTs + units(tickAtLastTs, until, tpBar) - currentBar;
    for (let i = 0; i < n; i++) {
      currentBar += 1;
      tickAtBar = tickAtLastTs + (currentBar - barAtLastTs) * tpBar;
      if (bars.use_bar_end_tokens && currentBar > 0) out.push("Bar_End");
      // MidiTok numbers bars with `current_bar + i`
      out.push(
        bars.max_bar_embedding != null ? `Bar_${currentBar + i}` : "Bar_None",
      );
      if (c.use_time_signatures && !(type === "TimeSig" && i + 1 === n))
        out.push(`TimeSig_${ts[0]}/${ts[1]}`);
    }
  };
  let last: Ev | undefined;
  for (const e of events) {
    last = e;
    if (e.time !== previousTick) {
      if (c.use_rests && e.time - previousNoteEnd >= d.restTicks(tpBeat)[0]) {
        previousTick = Math.max(previousNoteEnd, previousTick);
        let rest = e.time - previousTick;
        const bins = d.restTicks(tpBeat);
        while (rest >= bins[0]) {
          let k = bins.length - 1;
          while (bins[k] > rest) k--;
          out.push(`Rest_${d.durText(d.rests[k])}`);
          previousTick += bins[k];
          rest -= bins[k];
        }
        const real = barAtLastTs + units(tickAtLastTs, previousTick, tpBar);
        if (real > currentBar) {
          if (currentBar === -1) currentBar = 0;
          tickAtBar += (real - currentBar) * tpBar;
          currentBar = real;
        }
      }
      addBars(e.time, e.type);
      if (e.type !== "TimeSig")
        out.push(`Position_${units(tickAtBar, e.time, tpPos)}`);
      previousTick = e.time;
    }
    if (e.type === "TimeSig") {
      barAtLastTs += units(tickAtLastTs, e.time, tpBar);
      tickAtLastTs = e.time;
      ts = String(e.value).split("/").map(Number) as [number, number];
      tpBeat = ticksPerBeat(ts[1], division);
      tpBar = tpBeat * ts[0];
      tpPos = Math.floor(tpBeat / d.maxPos);
      previousTick -= 1;
    }
    out.push(`${e.type}_${e.value}`);
    if (e.type === "Pitch" || e.type === "PitchDrum")
      previousNoteEnd = Math.max(previousNoteEnd, e.end);
    else if (e.type === "Program" || e.type === "Tempo" || e.type === "TimeSig")
      previousNoteEnd = Math.max(previousNoteEnd, e.time);
  }
  if (last && previousNoteEnd > previousTick && bars.add_trailing_bars)
    addBars(previousNoteEnd, last.type);
  return out;
}

// ---------------------------------------------------------------------------
// decode

/**
 * The notes, meters and tempos of REMI tokens, as MidiTok decodes them:
 * positions in quarter notes on the tokenizer's grid, the meters and tempos
 * of the first sequence. A note needs its velocity and duration tokens
 * after its pitch; what doesn't follow the grammar is skipped. Without
 * programs in the tokens every note is program 0. As MidiTok, only
 * `Bar_None` moves to the next bar (numbered bars don't). Drums (`PitchDrum`
 * tokens, or `Program_-1`) are channel 9, also without programs, where
 * MidiTok decodes them as pitches; everything else is channel 0, and each
 * program or sequence is its own `track`, so `MidiFile.fromEvents` writes
 * a track for each instrument.
 *
 * @param tokenizer - the tokenizer
 * @param tokens - a sequence, or a list of sequences (as `encode` gives)
 * @returns notes, meters and tempos
 * @example
 * Remi.decode(tokenizer, ["Bar_None", "TimeSig_4/4", "Position_4", "Pitch_60", "Velocity_91", "Duration_1.0.8"]).notes;
 * // => [{ value: 60, start: [1, 2], duration: [1, 1], velocity: 91, program: 0, channel: 0, track: 0 }]
 */
export function decode(
  tokenizer: RemiTokenizer,
  tokens: string[] | string[][],
): RemiDecoded {
  const empty: RemiDecoded = { notes: [], meters: [], tempos: [] };
  const d = tokenizer && !tokenizer.empty ? derive(tokenizer) : null;
  if (!d || !Array.isArray(tokens)) return empty;
  const c = d.c;
  const seqs: string[][] = (
    tokens.length && Array.isArray(tokens[0]) ? tokens : [tokens]
  ) as string[][];
  const tpq = d.timeDivision;
  const durOffset = c.use_velocities ? 2 : 1;
  const byProgram = new Map<number, RemiDecodedNote[]>();
  const notes: RemiDecodedNote[] = [];
  const meters: Meter[] = [];
  const tempos: { time: number; qpm: number }[] = [];
  const split = (t: unknown): [string, string] => {
    const s = String(t);
    const i = s.indexOf("_");
    return i < 0 ? [s, ""] : [s.slice(0, i), s.slice(i + 1)];
  };
  seqs.forEach((seq, si) => {
    if (!Array.isArray(seq)) return;
    if (si === 0) {
      if (c.use_time_signatures)
        for (const t of seq) {
          const [type, val] = split(t);
          if (type === "TimeSig") {
            const [n, den] = val.split("/").map(Number);
            meters.push({ time: 0, numerator: n, denominator: den });
            break;
          }
          if (["Pitch", "PitchDrum", "Velocity", "Duration"].includes(type))
            break;
        }
      if (!meters.length)
        meters.push({ time: 0, numerator: 4, denominator: 4 });
    }
    let ts = meters[meters.length - 1];
    let tpBar = ticksPerBeat(ts.denominator, tpq) * ts.numerator;
    let tpBeat = d.tpbPerTs(ts.denominator);
    let tpPos = Math.floor(tpBeat / d.maxPos);
    let tick = 0;
    let tickAtLastTs = 0;
    let tickAtBar = 0;
    let bar = -1;
    let barAtLastTs = 0;
    let program = 0;
    let prevEnd = 0;
    let isDrum = false;
    if (!d.oneStream && c.use_programs)
      for (const t of seq) {
        const [type, val] = split(t);
        if (type === "Program") {
          program = Number(val);
          if (program === -1) [isDrum, program] = [true, 0];
          break;
        }
      }
    let useDuration = d.useDuration.has(program);
    seq.forEach((token, ti) => {
      const [type, val] = split(token);
      if (token === "Bar_None") {
        bar += 1;
        if (bar > 0) tick = tickAtBar + tpBar;
        tickAtBar = tick;
      } else if (type === "Rest") {
        const k = d.restIndex.get(val);
        if (k === undefined) return;
        tick = Math.max(prevEnd, tick) + d.restTicks(tpBeat)[k];
        const real = barAtLastTs + Math.floor((tick - tickAtLastTs) / tpBar);
        if (real > bar) {
          if (bar === -1) bar = 0;
          tickAtBar += (real - bar) * tpBar;
          bar = real;
        }
      } else if (type === "Position") {
        if (bar === -1) bar = 0;
        tick = tickAtBar + Number(val) * tpPos;
      } else if (type === "Pitch" || type === "PitchDrum") {
        const pitch = Number(val);
        if (!(pitch >= d.pitchRange[0] && pitch <= d.pitchRange[1])) return;
        const vt = c.use_velocities ? seq[ti + 1] : "Velocity_100";
        const dt = useDuration ? seq[ti + durOffset] : null;
        if (vt === undefined || (useDuration && dt === undefined)) return;
        const [velType, vel] = split(vt);
        const [durType, durVal] = dt ? split(dt) : ["Duration", ""];
        if (velType !== "Velocity" || durType !== "Duration") return;
        let dur: number;
        if (dt) {
          const k = d.durIndex.get(durVal);
          if (k === undefined) return;
          dur = d.durationTicks(tpBeat)[k];
        } else dur = Math.trunc(c.default_note_duration * tpBeat);
        // a PitchDrum is a drum, also without programs (where MidiTok
        // decodes it as a pitch)
        const drum =
          type === "PitchDrum" || (d.oneStream ? program === -1 : isDrum);
        const note: RemiDecodedNote = {
          value: pitch,
          start: ratio(tick, tpq),
          duration: ratio(dur, tpq),
          velocity: Number(vel),
          program: d.oneStream ? (program === -1 ? 0 : program) : program,
          channel: drum ? 9 : 0,
          track: si,
        };
        if (d.oneStream) {
          if (!byProgram.has(program)) byProgram.set(program, []);
          note.track = [...byProgram.keys()].indexOf(program);
          byProgram.get(program)!.push(note);
        }
        notes.push(note);
        prevEnd = Math.max(prevEnd, tick + dur);
      } else if (type === "Program") {
        program = Number(val);
        useDuration = d.useDuration.has(program);
      } else if (type === "Tempo") {
        if (si === 0) tempos.push({ time: tick, qpm: Number(val) });
        prevEnd = Math.max(prevEnd, tick);
      } else if (type === "TimeSig") {
        const [n, den] = val.split("/").map(Number);
        if (n !== ts.numerator || den !== ts.denominator) {
          ts = { time: tick, numerator: n, denominator: den };
          if (si === 0) meters.push(ts);
          tickAtLastTs = tickAtBar;
          barAtLastTs = bar;
          tpBar = ticksPerBeat(den, tpq) * n;
          tpBeat = d.tpbPerTs(den);
          tpPos = Math.floor(tpBeat / d.maxPos);
        }
      }
    });
  });
  // one stream: notes grouped by program, in order of appearance (MidiTok's tracks)
  const ordered = d.oneStream ? [...byProgram.values()].flat() : notes;
  return {
    notes: ordered,
    meters: meters.map((m) => ({
      value: `${m.numerator}/${m.denominator}`,
      start: ratio(m.time, tpq),
    })),
    tempos: tempos.map((t) => ({ start: ratio(t.time, tpq), qpm: t.qpm })),
  };
}

/**
 * The ids of tokens (their index in the vocabulary); unknown tokens are left
 * out.
 *
 * @param tokenizer - the tokenizer
 * @param tokens - a sequence of tokens
 * @returns the ids
 * @example
 * Remi.ids(tokenizer, ["Bar_None", "Pitch_60"]); // => [4, 44]
 */
export function ids(tokenizer: RemiTokenizer, tokens: string[]): number[] {
  const d = tokenizer && !tokenizer.empty ? derive(tokenizer) : null;
  if (!d || !Array.isArray(tokens)) return [];
  const out: number[] = [];
  for (const t of tokens) {
    const id = d.ids.get(t);
    if (id !== undefined) out.push(id);
  }
  return out;
}

/**
 * The tokens of ids; ids out of the vocabulary are left out.
 *
 * @param tokenizer - the tokenizer
 * @param ids - a sequence of ids
 * @returns the tokens
 * @example
 * Remi.tokens(tokenizer, [4, 44]); // => ["Bar_None", "Pitch_60"]
 */
export function tokens(tokenizer: RemiTokenizer, ids: number[]): string[] {
  if (!tokenizer || tokenizer.empty || !Array.isArray(ids)) return [];
  const out: string[] = [];
  for (const id of ids) {
    const t = tokenizer.vocab[id];
    if (Number.isInteger(id) && t !== undefined) out.push(t);
  }
  return out;
}
