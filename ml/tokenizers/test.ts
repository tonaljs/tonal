import * as BeatMap from "@tonaljs/beat-map";
import * as Chart from "@tonaljs/chart";
import { describe, expect, test } from "vitest";
import { Anticipation, CompoundNote, Remi } from "./index";

const deepFreeze = <T>(x: T): T => {
  if (x && typeof x === "object") {
    Object.values(x).forEach(deepFreeze);
    Object.freeze(x);
  }
  return x;
};

describe("@tonaljs/tokenizers", () => {
  describe("Remi vocabulary", () => {
    test("in MidiTok's order", () => {
      const tokenizer = Remi.config({
        pitch_range: [60, 62],
        beat_res: { "0_1": 2 },
        num_velocities: 2,
        special_tokens: ["PAD"],
        use_time_signatures: false,
        use_pitchdrum_tokens: false,
      });
      expect(tokenizer.vocab).toEqual([
        "PAD_None",
        "Bar_None",
        "Pitch_60",
        "Pitch_61",
        "Pitch_62",
        "Velocity_63",
        "Velocity_127",
        "Duration_0.1.2",
        "Duration_1.0.2",
        // 2 positions a beat, 4 beats a bar
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `Position_${i}`),
      ]);
    });

    test("the defaults", () => {
      const tokenizer = Remi.config();
      expect(tokenizer.empty).toBe(false);
      expect(tokenizer.version).toBe("3.1.1");
      expect(tokenizer.vocab.length).toBe(357);
      expect(tokenizer.vocab.slice(0, 6)).toEqual([
        "PAD_None",
        "BOS_None",
        "EOS_None",
        "MASK_None",
        "Bar_None",
        "Pitch_21",
      ]);
      expect(tokenizer.vocab.slice(-3)).toEqual([
        "TimeSig_2/4",
        "TimeSig_1/4",
        "TimeSig_4/4",
      ]);
      expect(
        Remi.config({ use_programs: true, use_tempos: true }).vocab.length,
      ).toBe(518);
    });

    test("tempos, rests and programs", () => {
      const tokenizer = Remi.config({
        use_tempos: true,
        num_tempos: 3,
        tempo_range: [60, 120],
        use_rests: true,
        beat_res_rest: { "0_2": 1 },
        use_programs: true,
        programs: [0, -1],
        use_time_signatures: false,
      });
      const of = (type: string) =>
        tokenizer.vocab.filter((t) => t.startsWith(`${type}_`));
      expect(of("Tempo")).toEqual(["Tempo_60.0", "Tempo_90.0", "Tempo_120.0"]);
      expect(of("Rest")).toEqual(["Rest_1.0.1", "Rest_2.0.1"]);
      expect(of("Program")).toEqual(["Program_0", "Program_-1"]);
    });

    test("a MidiTok file: its version and the order of its time signatures", () => {
      // by hand: JSON.stringify would sort the keys of time_signature_range
      const file = (version: string) =>
        `{"config": {"pitch_range": [60, 63], "drums_pitch_range": [35, 37],
          "beat_res": {"0_1": 1}, "num_velocities": 1,
          "special_tokens": ["PAD_None"],
          "time_signature_range": {"8": [6], "4": [3, 4]}},
          "tokenization": "REMI", "miditok_version": "${version}"}`;
      const v31 = Remi.fromMidiTok(file("3.1.1"));
      const v30 = Remi.fromMidiTok(file("3.0.3"));
      // before 3.1 the ranges leave out their end
      expect(v31.vocab.filter((t) => t.startsWith("Pitch"))).toEqual([
        "Pitch_60",
        "Pitch_61",
        "Pitch_62",
        "Pitch_63",
        "PitchDrum_35",
        "PitchDrum_36",
        "PitchDrum_37",
      ]);
      expect(v30.vocab.filter((t) => t.startsWith("Pitch"))).toEqual([
        "Pitch_60",
        "Pitch_61",
        "Pitch_62",
        "PitchDrum_35",
        "PitchDrum_36",
      ]);
      // the file's order, not JSON.parse's
      expect(v31.vocab.filter((t) => t.startsWith("TimeSig"))).toEqual([
        "TimeSig_6/8",
        "TimeSig_3/4",
        "TimeSig_4/4",
      ]);
    });

    test("toMidiTok writes what fromMidiTok reads", () => {
      const tokenizer = Remi.config({
        use_tempos: true,
        time_signature_range: [
          [8, [6]],
          [4, [3, 4]],
        ],
      });
      const text = Remi.toMidiTok(tokenizer);
      expect(text).toContain('"time_signature_range": {"8": [6], "4": [3,4]}');
      const back = Remi.fromMidiTok(text);
      expect(back.vocab).toEqual(tokenizer.vocab);
      expect(back.version).toBe("3.1.1");
      expect(Remi.toMidiTok(Remi.fromMidiTok("x"))).toBe("");
    });

    test("what isn't supported gives an empty tokenizer", () => {
      expect(
        Remi.config({ use_chords: true, use_sustain_pedals: true }),
      ).toEqual({
        empty: true,
        problems: [
          "unsupported: use_chords",
          "unsupported: use_sustain_pedals",
        ],
        version: "",
        config: {},
        vocab: [],
      });
      expect(Remi.fromMidiTok("not json").problems).toEqual(["not JSON"]);
      expect(
        Remi.fromMidiTok(JSON.stringify({ config: {}, tokenization: "TSD" }))
          .problems,
      ).toEqual(["tokenization TSD: only REMI"]);
      expect(
        Remi.fromMidiTok(
          JSON.stringify({ config: {}, tokenization: "REMI", _model: "{}" }),
        ).problems,
      ).toEqual(["a trained model (BPE)"]);
      expect(Remi.config({ ac_polyphony_bar: true }).problems).toEqual([
        "unsupported: attribute controls",
      ]);
    });
  });

  describe("Remi encode and decode", () => {
    const tokenizer = Remi.config({ use_tempos: true, use_rests: true });
    const notes = deepFreeze([
      { value: 64, start: 0, duration: 1, velocity: 80 },
      { value: 60, start: 0, duration: 1, velocity: 80 },
      { value: 67, start: 0, duration: 2, velocity: 80 },
      { value: 72, start: [5, 2], duration: [1, 2] },
      // out of the pitch range: left out
      { value: 10, start: 0, duration: 1 },
      // drums: their own sequence
      { value: 36, start: 0, duration: [1, 4], channel: 9 },
      // never ended: left out
      { value: 62, start: 9, duration: 1, unclosed: true },
      { value: 62, start: 12, duration: 1 },
    ] as Remi.RemiNote[]);
    // 3/4 in the middle of the second bar: moved to the third
    const meters = deepFreeze([
      { value: "4/4", start: 0 },
      { value: "3/4", start: 6 },
    ]);
    const beatMap = BeatMap.fromTempos([{ position: 0, qpm: 100 }]);

    test("tokens", () => {
      expect(Remi.encode(tokenizer, notes, { meters, beatMap })).toEqual([
        [
          "Bar_None",
          "TimeSig_4/4",
          "Position_0",
          "Tempo_100.97",
          // notes together keep the order given
          "Pitch_64",
          "Velocity_79",
          "Duration_1.0.8",
          "Pitch_60",
          "Velocity_79",
          "Duration_1.0.8",
          "Pitch_67",
          "Velocity_79",
          "Duration_2.0.8",
          "Rest_0.4.8",
          "Position_20",
          "Pitch_72",
          "Velocity_99",
          "Duration_0.4.8",
          "Rest_5.0.2",
          "TimeSig_3/4",
          "Rest_4.0.2",
          "Position_8",
          "Pitch_62",
          "Velocity_99",
          "Duration_1.0.8",
        ],
        [
          "Bar_None",
          "TimeSig_4/4",
          "Position_0",
          "Tempo_100.97",
          "PitchDrum_36",
          "Velocity_99",
          "Duration_0.2.8",
          "Rest_7.1.2",
          "Rest_0.2.8",
          "TimeSig_3/4",
        ],
      ]);
    });

    test("decode", () => {
      const decoded = Remi.decode(
        tokenizer,
        Remi.encode(tokenizer, notes, { meters, beatMap }),
      );
      expect(decoded.meters).toEqual([
        { value: "4/4", start: [0, 1] },
        { value: "3/4", start: [8, 1] },
      ]);
      expect(decoded.tempos).toEqual([{ start: [0, 1], qpm: 100.97 }]);
      expect(
        decoded.notes.map((n) => [
          n.value,
          n.start,
          n.duration,
          n.velocity,
          n.channel,
          n.track,
        ]),
      ).toEqual([
        [64, [0, 1], [1, 1], 79, 0, 0],
        [60, [0, 1], [1, 1], 79, 0, 0],
        [67, [0, 1], [2, 1], 79, 0, 0],
        [72, [5, 2], [1, 2], 99, 0, 0],
        [62, [12, 1], [1, 1], 99, 0, 0],
        [36, [0, 1], [1, 4], 99, 9, 1],
      ]);
      // encode(decode(x)) gives x back
      const again = Remi.encode(tokenizer, decoded.notes, {
        meters: decoded.meters,
        beatMap: BeatMap.fromTempos([{ position: 0, qpm: 100.97 }]),
      });
      expect(again).toEqual(Remi.encode(tokenizer, notes, { meters, beatMap }));
    });

    test("meters from a chart", () => {
      const chart = Chart.parse("| C | G | 3/4 F | C |");
      const tokens = Remi.encode(
        Remi.config(),
        [{ value: 60, start: 8, duration: 1 }],
        {
          chart,
        },
      );
      expect(tokens[0].slice(0, 7)).toEqual([
        "Bar_None",
        "TimeSig_4/4",
        "Bar_None",
        "TimeSig_4/4",
        "Bar_None",
        "TimeSig_3/4",
        "Position_0",
      ]);
    });

    test("programs in one stream", () => {
      const one = Remi.config({
        use_programs: true,
        one_token_stream_for_programs: true,
        use_time_signatures: false,
      });
      const tokens = Remi.encode(one, [
        { value: 60, start: 0, duration: 1, program: 33 },
        { value: 64, start: 0, duration: 1, program: 0, track: 1 },
      ]);
      expect(tokens).toEqual([
        [
          "Bar_None",
          "Position_0",
          "Program_33",
          "Pitch_60",
          "Velocity_99",
          "Duration_1.0.8",
          "Program_0",
          "Pitch_64",
          "Velocity_99",
          "Duration_1.0.8",
        ],
      ]);
      expect(
        Remi.decode(one, tokens).notes.map((n) => [
          n.value,
          n.program,
          n.track,
        ]),
      ).toEqual([
        [60, 33, 0],
        [64, 0, 1],
      ]);
    });

    test("ids and tokens", () => {
      const t = Remi.config();
      expect(Remi.ids(t, ["Bar_None", "Pitch_60", "Nope"])).toEqual([4, 44]);
      expect(Remi.tokens(t, [4, 44, -1, 1e6, 0.5])).toEqual([
        "Bar_None",
        "Pitch_60",
      ]);
    });

    test("empty and invalid inputs", () => {
      const t = Remi.config();
      const empty = Remi.config({ use_chords: true });
      expect(Remi.encode(empty, notes)).toEqual([]);
      // no notes: the time signature at the start
      expect(Remi.encode(t, [])).toEqual([["Bar_None", "TimeSig_4/4"]]);
      expect(Remi.encode(t, null as never)).toEqual([
        ["Bar_None", "TimeSig_4/4"],
      ]);
      expect(Remi.decode(empty, ["Bar_None"])).toEqual({
        notes: [],
        meters: [],
        tempos: [],
      });
      expect(Remi.decode(t, null as never)).toEqual({
        notes: [],
        meters: [],
        tempos: [],
      });
      // a pitch without its velocity and duration is skipped
      expect(
        Remi.decode(t, ["Bar_None", "Position_0", "Pitch_60"]).notes,
      ).toEqual([]);
      expect(Remi.ids(empty, ["Bar_None"])).toEqual([]);
      expect(Remi.tokens(t, null as never)).toEqual([]);
    });
  });

  describe("Anticipation", () => {
    test("three ids a note", () => {
      const notes = deepFreeze([
        { value: 60, start: 0, duration: 1 },
        // drums: instrument 128; at most 999 steps
        { value: 36, start: [1, 2], duration: 100, channel: 9 },
        // never ended: 25 steps
        { value: 64, start: 1, duration: 1, program: 33, unclosed: true },
        { value: 200, start: 0, duration: 1 },
      ]);
      expect(Anticipation.encode(notes)).toEqual([
        0,
        10050,
        11060,
        25,
        10999,
        11000 + 128 * 128 + 36,
        50,
        10025,
        11000 + 128 * 33 + 64,
      ]);
    });

    test("seconds from the beat map", () => {
      const beatMap = BeatMap.fromTempos([{ position: 0, qpm: 60 }]);
      const ids = Anticipation.encode([{ value: 60, start: 1, duration: 1 }], {
        beatMap,
      });
      expect(ids).toEqual([100, 10100, 11060]);
      expect(Anticipation.decode(ids, { beatMap })).toEqual([
        {
          value: 60,
          start: 1,
          duration: 1,
          program: 0,
          channel: 0,
          time: 1,
          timeDuration: 1,
        },
      ]);
    });

    test("decode skips what isn't a triple", () => {
      const V = Anticipation.VOCAB;
      expect(
        Anticipation.decode([
          V.SEPARATOR,
          50,
          10050,
          11000 + 128 * 128 + 36,
          V.REST,
          // an anticipated control
          V.ATIME_OFFSET + 100,
          V.ADUR_OFFSET + 50,
          V.ANOTE_OFFSET + 60,
        ]).map((n) => [n.value, n.channel, n.time]),
      ).toEqual([
        [36, 9, 0.5],
        [60, 0, 1],
      ]);
      expect(Anticipation.decode(null as never)).toEqual([]);
      expect(Anticipation.encode(null as never)).toEqual([]);
    });
  });

  describe("CompoundNote", () => {
    test("rows sorted by onset and pitch", () => {
      const notes = deepFreeze([
        { value: 64, start: 0, duration: 1 },
        { value: 60, start: 0, duration: 1 },
        // past the last bins
        { value: 67, start: 20, duration: 30, velocity: 127 },
      ]);
      expect(CompoundNote.encode(notes)).toEqual([
        [0, 60, 23, 12],
        [0, 64, 23, 12],
        [58, 67, 104, 15],
      ]);
    });

    test("decode", () => {
      expect(
        CompoundNote.decode([
          [0, 60, 23, 10],
          [24, 64, 23, 10],
          [99, 64, 23, 10],
        ]).map((n) => [n.value, n.start, n.duration, n.velocity, n.time]),
      ).toEqual([
        [60, 0, 1, 84, 0],
        [64, 1, 1, 84, 0.5],
      ]);
    });

    test("another vocabulary", () => {
      const options = {
        stepsPerSecond: 4,
        delta: [0, 1, 2, 4],
        duration: [1, 2, 4],
        velocityStep: 32,
        beatMap: BeatMap.fromTempos([{ position: 0, qpm: 60 }]),
      };
      const rows = CompoundNote.encode(
        [
          { value: 60, start: 0, duration: 1, velocity: 100 },
          { value: 62, start: [1, 2], duration: [1, 4], velocity: 20 },
        ],
        options,
      );
      expect(rows).toEqual([
        [0, 60, 2, 3],
        [2, 62, 0, 0],
      ]);
      expect(
        CompoundNote.decode(rows, options).map((n) => [
          n.start,
          n.duration,
          n.velocity,
        ]),
      ).toEqual([
        [0, 1, 112],
        [0.5, 0.25, 16],
      ]);
    });
  });
});
