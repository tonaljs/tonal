"use client";

import * as IReal from "@tonaljs/ireal";
import { DynamicCodeBlock } from "fumadocs-ui/components/dynamic-codeblock";
import { useEffect, useMemo, useState } from "react";
import { Chart, Chord, Progression, Time } from "tonal";
import { audioTime } from "@/lib/piano";
import {
  type Brick,
  keyColor,
  type Roadmap,
  type RoadmapBar,
  roadmap,
  sameKey,
  shortKey,
} from "@/lib/roadmap";
import { voice } from "@/lib/voice";
import { Chip, PianoMessage, show as showJson } from "./controls";
import { usePiano } from "./use-piano";

// Examples written for this page (not transcriptions): a playlist as an
// iReal Pro link, and charts as text
const PLAYLIST =
  "irealbook://Blues in F=Example=Medium Swing=F=n=[T44F7 |Bb7 |F7 |C-7 F7 |Bb7 |Bo7 |F7 |A-7 D7 |G-7 |C7 |F7 D7 |G-7 C7 Z" +
  "=Up a Third=Example=Medium Swing=F=n={*AT44F^7 D-7 |G-7 C7 |A-7 D7 |G-7 C7 |N1F^7 |C-7 F7 }|N2F^7 |F^7 ][*BBb^7 |Ab-7 Db7 |Gb^7 |E-7 A7 |D^7 |Ab-7 Db7 |Gb^7 |G-7 C7 ][*AF^7 D-7 |G-7 C7 |A-7 D7 |G-7 C7 |F^7 |F^7 Z" +
  "=Two Tonics=Example=Medium Swing=G-=n=[*AT44C-7 |F7 |Bb^7 |Eb^7 |Ah7 |D7b9 |G-6 |G-6 ][*BAh7 |D7b9 |G-6 |G-6 |C-7 |F7 |Bb^7 |Eb^7 ][*CAh7 |D7b9 |G-7 C7 |F-7 Bb7 |Eb^7 |Ah7 D7b9 |G-6 |G-6 Z" +
  "=Roadmap examples";

const EXAMPLES: { title: string; text: string }[] = [
  { title: "A playlist (iReal Pro link)", text: PLAYLIST },
  {
    title: "Rhythm changes",
    text:
      "[A] |: Bb6 G7 | Cm7 F7 | Dm7 G7 | Cm7 F7 |\n" +
      "| Fm7 Bb7 | Ebmaj7 Ab7 | Dm7 G7 |1 Cm7 F7 :|2 Cm7 F7 | Bb6 ||\n" +
      "[B] | D7 | D7 | G7 | G7 | C7 | C7 | F7 | F7 ||\n" +
      "[A] | Bb6 G7 | Cm7 F7 | Dm7 G7 | Cm7 F7 |\n" +
      "| Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bb6 |",
  },
  {
    title: "Bridge in thirds",
    text:
      "[A] | Fmaj7 Dm7 | Gm7 C7 | Am7 D7 | Gm7 C7 |\n" +
      "| Fmaj7 | Cm7 F7 | Bbmaj7 | Gm7 C7 ||\n" +
      "[B] | Fmaj7 | Abm7 Db7 | Gbmaj7 | Em7 A7 |\n" +
      "| Dmaj7 | Abm7 Db7 | Gbmaj7 | Gm7 C7 ||\n" +
      "[A] | Fmaj7 Dm7 | Gm7 C7 | Am7 D7 | Gm7 C7 | F6 |",
  },
  {
    title: "Minor, D.S. al Coda",
    text:
      "[A] | <Segno> Cm7 | F7 | Bbmaj7 | Ebmaj7 |\n" +
      "| Am7b5 | D7b9 | Gm6 | Gm6 <To Coda> ||\n" +
      "[B] | Am7b5 | D7b9 | Gm6 | Gm6 |\n" +
      "| Cm7 | F7 | Bbmaj7 | Ebmaj7 <D.S. al Coda> ||\n" +
      "[Coda] | <Coda> Am7b5 | D7b9 | Gm6 | Gm6 |",
  },
];

// JSON for the code panel, with a space after every comma
const show = (value: unknown) => showJson(value).replace(/,(?=[-\d[{])/g, ", ");

// a quarter note lasts half a second when the song is played (120 bpm)
const QUARTER = 0.5;
// played bars a line, at most
const LINE = 8;

// the color of a named progression, by its family
const FAMILY: Record<string, string> = {
  cadence: "bg-sky-500",
  launcher: "bg-amber-500",
  turnaround: "bg-violet-500",
  blues: "bg-teal-500",
  pop: "bg-rose-400",
};

type Song = {
  title: string;
  composer: string;
  style: string;
  /** the key written on the chart, as tonal names it ("" if none) */
  keyName: string;
  chart: Chart.Chart;
};

const isLink = (text: string) => /^\s*irealb(ook)?:\/\//.test(text);

// the songs of the text: an iReal Pro link, or a chart
function songsOf(
  text: string,
  meta: Omit<Song, "chart">,
): { name: string; songs: Song[]; problems: string[] } {
  if (isLink(text)) {
    const playlist = IReal.parse(text.trim());
    return {
      name: playlist.name,
      problems: playlist.problems,
      songs: playlist.songs.map((s) => ({
        title: s.title,
        composer: s.composer,
        style: s.style,
        keyName: s.keyName,
        chart: s.chart,
      })),
    };
  }
  return {
    name: "",
    problems: [],
    songs: [{ ...meta, chart: Chart.parse(text) }],
  };
}

const NO_META = { title: "", composer: "", style: "", keyName: "" };
const quarters = (f: [number, number]) => Time.toNumber(f) ?? 0;

export function SongRoadmap() {
  const [text, setText] = useState(EXAMPLES[0].text);
  const [meta, setMeta] = useState<Omit<Song, "chart">>(NO_META);
  const [selected, setSelected] = useState(1);
  const [linkRead, setLinkRead] = useState(false);
  const { status, playSteps, stop, playing } = usePiano();
  const [now, setNow] = useState<number | null>(null);

  // read the song of a shared link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const chart = params.get("chart");
    if (chart) {
      setText(chart);
      setMeta({
        title: params.get("title") ?? "",
        composer: params.get("composer") ?? "",
        style: params.get("style") ?? "",
        keyName: params.get("key") ?? "",
      });
      setSelected(0);
    }
    setLinkRead(true);
  }, []);

  const playlist = useMemo(() => songsOf(text, meta), [text, meta]);
  const index = Math.min(selected, playlist.songs.length - 1);
  const song = playlist.songs[index];
  const map = useMemo(() => (song ? roadmap(song.chart) : null), [song]);

  // keep the link up to date: the song, as a chart
  useEffect(() => {
    if (!linkRead || !song) return;
    const params = new URLSearchParams({ chart: Chart.toText(song.chart) });
    if (song.title) params.set("title", song.title);
    if (song.composer) params.set("composer", song.composer);
    if (song.style) params.set("style", song.style);
    if (song.keyName) params.set("key", song.keyName);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params.toString().replaceAll("+", "%20")}`,
    );
  }, [linkRead, song]);

  // what Play plays: each chord of the played form for its duration
  const steps = useMemo(
    () =>
      (map?.chords ?? []).map((c) => ({
        notes: c.rest ? [] : voice(Chord.get(c.value).notes),
        duration: quarters(c.duration) * QUARTER,
      })),
    [map],
  );

  // follow the playback: the played bar at the time of the audio clock
  useEffect(() => {
    if (!playing || !map) {
      setNow(null);
      return;
    }
    let frame = 0;
    const tick = () => {
      const at = (audioTime() - playing.start) / QUARTER;
      const bar = map.bars.findIndex(
        (b) =>
          quarters(b.start) <= at &&
          at < quarters(b.start) + quarters(b.duration),
      );
      setNow((before) => (before === bar ? before : bar < 0 ? null : bar));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, map]);

  function load(value: string) {
    stop();
    setText(value);
    setMeta(NO_META);
    setSelected(0);
  }

  async function openFile(file: File) {
    const content = await file.text();
    // an iReal Pro export is a web page with the link in it
    const link = /irealb(?:ook)?:\/\/[^"'\s<>]+/.exec(content)?.[0];
    load(link ?? content);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="song-roadmap-input" className="text-sm font-medium">
          An iReal Pro link (a song or a playlist), or a chart: bars between “|”
        </label>
        <textarea
          id="song-roadmap-input"
          value={text}
          rows={4}
          onChange={(e) => load(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          className="rounded-lg border border-fd-border bg-fd-background px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-fd-ring"
        />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-fd-muted-foreground">Try:</span>
          {EXAMPLES.map((example) => (
            <Chip key={example.title} onClick={() => load(example.text)}>
              {example.title}
            </Chip>
          ))}
          <label className="ms-auto cursor-pointer rounded-md bg-fd-secondary px-2 py-0.5 hover:bg-fd-accent">
            Open a file…
            <input
              type="file"
              accept=".html,.htm,.txt"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void openFile(file);
              }}
            />
          </label>
        </div>
        <p className="text-xs text-fd-muted-foreground">
          In iReal Pro, share a song or a playlist as a link, or export a
          playlist as a web page and open it here. The songs are read in this
          page; nothing is sent anywhere.
        </p>
      </div>

      {playlist.problems.length ? (
        <p className="text-sm text-rose-600">{playlist.problems.join("; ")}</p>
      ) : null}

      {playlist.songs.length > 1 ? (
        <PlaylistTable
          name={playlist.name}
          songs={playlist.songs}
          selected={index}
          onSelect={(i) => {
            stop();
            setSelected(i);
          }}
        />
      ) : null}

      {song && map ? (
        <>
          <SongHeader song={song} map={map} />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground hover:opacity-90"
              onClick={playing ? stop : () => playSteps(steps)}
              disabled={!steps.length}
            >
              {playing ? "Stop" : "Play the song"}
            </button>
            <PianoMessage status={status} />
          </div>
          <KeyStrip map={map} />
          <RoadmapGrid map={map} now={now} />
          <Checks song={song} map={map} />
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">The code</h2>
            <DynamicCodeBlock lang="js" code={code(text, index, song, map)} />
          </section>
        </>
      ) : (
        <p className="text-fd-muted-foreground">
          Paste an iReal Pro link, or write some bars, like “| Dm7 | G7 | Cmaj7
          |”.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The playlist: every song at a glance, read in chunks so the page stays
// responsive with hundreds of songs

type Row = {
  index: number;
  title: string;
  written: string;
  read: string;
  areas: number;
  checks: number;
};

function PlaylistTable({
  name,
  songs,
  selected,
  onSelect,
}: {
  name: string;
  songs: Song[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState("");
  const [oddFirst, setOddFirst] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let next = 0;
    const all: Row[] = [];
    setRows([]);
    const chunk = () => {
      if (cancelled) return;
      const end = Math.min(songs.length, next + 40);
      for (; next < end; next++) {
        const s = songs[next];
        const r = roadmap(s.chart, { bricks: false });
        all.push({
          index: next,
          title: s.title,
          written: s.keyName,
          read: r.reference,
          areas: r.areas.length,
          checks: r.problems.length,
        });
      }
      setRows([...all]);
      if (next < songs.length) setTimeout(chunk, 0);
    };
    chunk();
    return () => {
      cancelled = true;
    };
  }, [songs]);

  const differs = (r: Row) => !!r.written && !sameKey(r.read, r.written);
  const odd = (r: Row) => (differs(r) ? 2 : 0) + (r.checks ? 1 : 0);
  const shown = rows
    .filter((r) => r.title.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => (oddFirst ? odd(b) - odd(a) : 0) || a.index - b.index);
  const agree = rows.filter((r) => r.written && !differs(r)).length;
  const withKey = rows.filter((r) => r.written).length;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">
        {name || "Playlist"}: {songs.length} songs
      </h2>
      <p className="text-sm text-fd-muted-foreground">
        {rows.length < songs.length
          ? `Reading… ${rows.length} of ${songs.length}`
          : `The key read is the written one for ${agree} of ${withKey} songs.`}{" "}
        The key read is the one the song spends most time in. Click a song to
        see its roadmap.
      </p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <input
          type="search"
          placeholder="Filter by title"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-fd-border bg-fd-background px-2 py-1"
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={oddFirst}
            onChange={(e) => setOddFirst(e.target.checked)}
          />
          Odd ones first (another key, or something to check)
        </label>
      </div>
      <div className="max-h-80 overflow-auto rounded-lg border border-fd-border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-fd-card text-start text-fd-muted-foreground">
            <tr>
              <th className="px-2 py-1 text-start font-medium">Song</th>
              <th className="px-2 py-1 text-start font-medium">Written</th>
              <th className="px-2 py-1 text-start font-medium">Read</th>
              <th className="px-2 py-1 text-end font-medium">Key areas</th>
              <th className="px-2 py-1 text-end font-medium">To check</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr
                key={r.index}
                onClick={() => onSelect(r.index)}
                aria-selected={r.index === selected}
                className={`cursor-pointer border-t border-fd-border ${
                  r.index === selected ? "bg-sky-500/10" : "hover:bg-fd-accent"
                }`}
              >
                <td className="px-2 py-1">{r.title || "—"}</td>
                <td className="px-2 py-1 font-mono">
                  {r.written ? shortKey(r.written) : "—"}
                </td>
                <td className="px-2 py-1 font-mono">
                  <KeyDot k={r.read} /> {r.read ? shortKey(r.read) : "—"}
                  {differs(r) ? (
                    <span
                      className="ms-1 text-amber-600"
                      title="another key than the written one"
                    >
                      ≠
                    </span>
                  ) : null}
                </td>
                <td className="px-2 py-1 text-end font-mono">{r.areas}</td>
                <td className="px-2 py-1 text-end font-mono">
                  {r.checks || ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// The song

function KeyDot({ k }: { k: string }) {
  if (!k) return null;
  return (
    <span
      className="inline-block size-2.5 rounded-full align-middle"
      style={{ background: keyColor(k) }}
    />
  );
}

function SongHeader({ song, map }: { song: Song; map: Roadmap }) {
  const total = map.areas.reduce((t, a) => t + a.quarters, 0) || 1;
  // the time in each key (pivot chords count in both)
  const byKey = new Map<string, number>();
  for (const a of map.areas)
    byKey.set(a.key, (byKey.get(a.key) ?? 0) + a.quarters);
  const route = map.areas.map((a) => shortKey(a.key)).join(" → ");
  return (
    <section className="flex flex-col gap-2">
      <div>
        <h2 className="text-2xl font-bold">{song.title || "The chart"}</h2>
        {song.composer || song.style ? (
          <p className="text-sm text-fd-muted-foreground">
            {[song.composer, song.style].filter(Boolean).join(" · ")}
          </p>
        ) : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        {song.keyName ? (
          <>
            <dt className="text-fd-muted-foreground">Written key</dt>
            <dd className="font-mono">{song.keyName}</dd>
          </>
        ) : null}
        <dt className="text-fd-muted-foreground">Key read</dt>
        <dd className="font-mono">
          <KeyDot k={map.reference} /> {map.reference || "—"}
          {song.keyName &&
          map.reference &&
          !sameKey(map.reference, song.keyName) ? (
            <span className="ms-2 font-sans text-amber-600">
              not the written key
            </span>
          ) : null}
        </dd>
        <dt className="text-fd-muted-foreground">Route</dt>
        <dd className="font-mono">{route || "—"}</dd>
        <dt className="text-fd-muted-foreground">Time in each key</dt>
        <dd className="flex flex-wrap gap-x-3 gap-y-1 font-mono">
          {[...byKey]
            .sort((a, b) => b[1] - a[1])
            .map(([k, q]) => (
              <span key={k}>
                <KeyDot k={k} /> {shortKey(k)} {Math.round((100 * q) / total)}%
              </span>
            ))}
        </dd>
      </dl>
    </section>
  );
}

// The key areas over time: two lanes, so areas that share a pivot overlap
function KeyStrip({ map }: { map: Roadmap }) {
  const last = map.chords[map.chords.length - 1];
  const total = last ? quarters(last.start) + quarters(last.duration) : 0;
  if (!total) return null;
  const at = (i: number) =>
    i >= map.chords.length ? total : quarters(map.chords[i].start);
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">Key areas over time</h3>
      <div className="relative h-14 overflow-hidden rounded-lg border border-fd-border bg-fd-card">
        {map.areas.map((a, i) => {
          const left = (100 * at(a.start)) / total;
          const width = (100 * (at(a.end) - at(a.start))) / total;
          return (
            <div
              key={i}
              title={`${a.key}: chords ${a.start + 1}–${a.end}`}
              className="absolute flex h-6 items-center overflow-hidden rounded px-1 font-mono text-xs font-semibold text-neutral-900"
              style={{
                left: `${left}%`,
                width: `${width}%`,
                top: i % 2 ? 28 : 2,
                background: keyColor(a.key, 0.9),
              }}
            >
              {width > 3 ? shortKey(a.key) : ""}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-fd-muted-foreground">
        From <span className="font-mono">Progression.keyAreas(chords)</span>:
        where two areas overlap, the chords there are pivots, in both keys.
      </p>
    </section>
  );
}

// the played bars in lines: a new line at each section, at most LINE a line
function lines(bars: RoadmapBar[]): number[][] {
  const out: number[][] = [];
  bars.forEach((bar, i) => {
    const line = out[out.length - 1];
    if (!line || bar.section !== undefined || line.length === LINE)
      out.push([i]);
    else line.push(i);
  });
  return out;
}

function RoadmapGrid({ map, now }: { map: Roadmap; now: number | null }) {
  // the named progression of each chord
  const brickOf = new Map<
    number,
    { brick: Brick; first: boolean; last: boolean }
  >();
  for (const b of map.bricks) {
    for (let i = b.start; i < b.start + b.length; i++) {
      brickOf.set(i, {
        brick: b,
        first: i === b.start,
        last: i === b.start + b.length - 1,
      });
    }
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">
        The roadmap
        {map.written ? " (the written bars: the form can't be played)" : ""}
      </h3>
      <div className="flex flex-col gap-1">
        {lines(map.bars).map((line, l) => (
          <ol key={l} className="grid grid-cols-4 gap-1 lg:grid-cols-8">
            {line.map((b) => {
              const bar = map.bars[b];
              return (
                <li
                  key={b}
                  className={`flex min-h-24 flex-col gap-1 rounded-md border p-1 ${
                    now === b
                      ? "border-amber-500 bg-amber-500/10"
                      : "border-fd-border"
                  }`}
                >
                  <div className="flex items-center gap-1 text-[10px] text-fd-muted-foreground">
                    {bar.section !== undefined ? (
                      <span className="rounded bg-fd-primary px-1 font-mono text-fd-primary-foreground">
                        {bar.section || "·"}
                      </span>
                    ) : null}
                    <span className="font-mono">{bar.written + 1}</span>
                    {bar.ending ? (
                      <span className="font-mono">{bar.ending}.</span>
                    ) : null}
                  </div>
                  <div className="flex flex-1 gap-1">
                    {bar.chords.length ? (
                      bar.chords.map((c) => (
                        <ChordCell
                          key={c}
                          map={map}
                          index={c}
                          brick={brickOf.get(c)}
                        />
                      ))
                    ) : (
                      <span className="p-1 text-fd-muted-foreground">—</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ))}
      </div>
      <Legend />
    </section>
  );
}

function ChordCell({
  map,
  index,
  brick,
}: {
  map: Roadmap;
  index: number;
  brick?: { brick: Brick; first: boolean; last: boolean };
}) {
  const c = map.chords[index];
  const background = c.pivot
    ? `linear-gradient(135deg, ${keyColor(c.key, 0.25)} 50%, ${keyColor(c.pivot.key, 0.25)} 50%)`
    : c.key && !c.rest
      ? keyColor(c.key, 0.18)
      : undefined;
  const numeral = c.pivot ? `${c.numeral} = ${c.pivot.numeral}` : c.numeral;
  const title = c.pivot
    ? `${c.value}: ${c.numeral} in ${c.key}, ${c.pivot.numeral} in ${c.pivot.key}`
    : `${c.value}${c.key ? `: ${c.numeral} in ${c.key}` : ""}`;
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-between" title={title}>
      <div className="flex flex-col rounded px-1 py-0.5" style={{ background }}>
        <span className="truncate font-mono text-sm font-bold">{c.value}</span>
        <span className="truncate font-mono text-[11px] text-fd-muted-foreground">
          {c.rest ? "" : numeral}
        </span>
      </div>
      {brick ? (
        <div className="mt-1 flex flex-col">
          <span
            className={`h-1 ${FAMILY[brick.brick.family] ?? "bg-neutral-400"} ${
              brick.first ? "rounded-s-full" : ""
            } ${brick.last ? "rounded-e-full" : ""}`}
          />
          <span className="h-3.5 truncate text-[10px] text-fd-muted-foreground">
            {brick.first ? `${brick.brick.name} · ${brick.brick.tonic}` : ""}
          </span>
        </div>
      ) : (
        <span className="mt-1 h-[1.125rem]" />
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fd-muted-foreground">
      <span>Color: the key of each chord (split on a pivot) ·</span>
      <span>numeral: in that key ·</span>
      <span>line under the chords: a named progression, by family:</span>
      {Object.entries(FAMILY).map(([family, color]) => (
        <span key={family} className="flex items-center gap-1">
          <span className={`h-1 w-4 rounded-full ${color}`} />
          {family}
        </span>
      ))}
    </div>
  );
}

function Checks({ song, map }: { song: Song; map: Roadmap }) {
  const items = [...map.problems];
  if (map.written) {
    items.unshift(
      "the form can't be played, so the roadmap reads the written bars, once",
    );
  }
  if (song.keyName && map.reference && !sameKey(map.reference, song.keyName)) {
    items.push(
      `the key read, ${map.reference}, isn't the written key, ${song.keyName}`,
    );
  }
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-1 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm">
      <h3 className="font-medium">Worth a look</h3>
      <ul className="flex flex-col gap-0.5">
        {items.map((p) => (
          <li key={p} className="font-mono text-xs">
            {p}
          </li>
        ))}
      </ul>
      <p className="text-xs text-fd-muted-foreground">
        Problems of the chart (<span className="font-mono">Chart.problems</span>
        ), a key area of a single chord (often a misreading), and a key read
        that isn&apos;t the written one. If one looks wrong to you, it may be a
        bug in tonal:{" "}
        <a href="https://github.com/tonaljs/tonal/issues" className="underline">
          tell us
        </a>
        .
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// The tonal calls behind what the page shows

function code(text: string, index: number, song: Song, map: Roadmap) {
  const lines: string[] = [];
  if (isLink(text)) {
    lines.push(
      'import { Chart, Progression } from "tonal";',
      'import * as IReal from "@tonaljs/ireal";',
      "",
      `const song = IReal.parse(link).songs[${index}];`,
      `[song.title, song.keyName]; // => ${show([song.title, song.keyName])}`,
      "const chart = song.chart;",
    );
  } else {
    const short = text.length > 80 ? `${text.slice(0, 77)}…` : text;
    lines.push(
      'import { Chart, Progression } from "tonal";',
      "",
      `const chart = Chart.parse(${show(short)});`,
    );
  }
  const chords = map.chords;
  const first = chords.slice(0, 4).map((c) => [c.value, c.start, c.duration]);
  lines.push(
    "",
    "// the chords as played, with their start and duration (quarter notes)",
    "const chords = Chart.chords(chart);",
    `chords.slice(0, 4).map((c) => [c.value, c.start, c.duration]);`,
    `// => ${show(first)}`,
    "",
    "// the key of each chord, and the key areas (overlapping on pivots)",
    `Progression.keys(chords).slice(0, 6); // => ${show(chords.slice(0, 6).map((c) => c.key))}`,
    `Progression.keyAreas(chords).slice(0, 3);`,
    `// => ${show(map.areas.slice(0, 3).map(({ key, start, end }) => ({ key, start, end })))}`,
  );
  const brick = map.bricks.find((b) => b.length >= 3) ?? map.bricks[0];
  if (brick) {
    const values = chords.map((c) => c.value);
    lines.push(
      "",
      "// named progressions, from the catalogue Progression.patterns()",
      "const symbols = chords.map((c) => c.value);",
      `Progression.find(symbols, ${show(brick.name)}).slice(0, 2);`,
      `// => ${show(Progression.find(values, brick.name).slice(0, 2))}`,
    );
  }
  const area = map.areas[1] ?? map.areas[0];
  if (area) {
    const tonic = area.key.split(" ")[0];
    const values = chords
      .slice(area.start, Math.min(area.end, area.start + 4))
      .map((c) => c.value);
    lines.push(
      "",
      `// numerals in the key of the area (${area.key})`,
      `Progression.toRomanNumerals(${show(tonic)}, ${show(values)});`,
      `// => ${show(Progression.toRomanNumerals(tonic, values))}`,
    );
  }
  return lines.join("\n");
}
