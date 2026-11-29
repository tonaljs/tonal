"use client";

import * as IReal from "@tonaljs/ireal";
import { useMemo, useState } from "react";
import { Chart } from "tonal";

/** A song read from an iReal Pro link, as a chart in text. */
export type ImportedSong = {
  title: string;
  /** the key written on the chart, as tonal names it ("" if none) */
  keyName: string;
  /** the chart as text, for an app that reads text (`Chart.toText`) */
  chart: string;
};

/**
 * Bring a song from iReal Pro into a chart app: paste a link (a song or a
 * playlist) or open an exported playlist page, then pick a song. The song
 * comes back as chart text (`IReal.parse`, then `Chart.toText`). Everything
 * is read in the page.
 */
export function IRealImport({
  onSong,
}: {
  onSong: (song: ImportedSong) => void;
}) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const [filter, setFilter] = useState("");
  const playlist = useMemo(
    () => (link.trim() ? IReal.parse(link.trim()) : null),
    [link],
  );
  const songs = playlist?.songs ?? [];
  const shown = songs
    .map((song, index) => ({ song, index }))
    .filter(({ song }) =>
      song.title.toLowerCase().includes(filter.toLowerCase()),
    )
    .slice(0, 200);

  function choose(index: number) {
    const song = songs[index];
    if (!song) return;
    onSong({
      title: song.title,
      keyName: song.keyName,
      chart: Chart.toText(song.chart),
    });
    // one song: done; a playlist stays open, to pick another
    if (songs.length === 1) setOpen(false);
  }

  async function openFile(file: File) {
    const content = await file.text();
    // an iReal Pro export is a web page with the link in it
    setLink(/irealb(?:ook)?:\/\/[^"'\s<>]+/.exec(content)?.[0] ?? content);
  }

  if (!open) {
    return (
      <button
        type="button"
        className="w-fit rounded-md bg-fd-secondary px-2 py-0.5 text-sm hover:bg-fd-accent"
        onClick={() => setOpen(true)}
      >
        From iReal Pro…
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-fd-border p-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="font-medium">From iReal Pro</span>
        <button
          type="button"
          className="ms-auto rounded-md px-2 hover:bg-fd-accent"
          aria-label="Close"
          onClick={() => setOpen(false)}
        >
          ×
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Paste an irealb:// link (a song or a playlist)"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-lg border border-fd-border bg-fd-background px-2 py-1 font-mono"
        />
        <label className="cursor-pointer rounded-md bg-fd-secondary px-2 py-1 hover:bg-fd-accent">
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
      {playlist?.problems.length ? (
        <p className="text-rose-600">{playlist.problems.join("; ")}</p>
      ) : null}
      {songs.length === 1 ? (
        <button
          type="button"
          className="w-fit rounded-lg bg-fd-primary px-3 py-1 font-medium text-fd-primary-foreground hover:opacity-90"
          onClick={() => choose(0)}
        >
          Use “{songs[0].title}”
        </button>
      ) : songs.length > 1 ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-fd-muted-foreground">
              {playlist?.name || "Playlist"}: {songs.length} songs
            </span>
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by title"
              className="rounded-lg border border-fd-border bg-fd-background px-2 py-1"
            />
          </div>
          <ul className="max-h-48 overflow-auto rounded-lg border border-fd-border">
            {shown.map(({ song, index }) => (
              <li key={index}>
                <button
                  type="button"
                  className="flex w-full gap-2 px-2 py-0.5 text-start hover:bg-fd-accent"
                  onClick={() => choose(index)}
                >
                  <span className="flex-1 truncate">{song.title}</span>
                  <span className="font-mono text-fd-muted-foreground">
                    {song.key}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="text-xs text-fd-muted-foreground">
        In iReal Pro, share a song or a playlist as a link, or export a playlist
        as a web page. It&apos;s read in this page (
        <span className="font-mono">IReal.parse</span>, then{" "}
        <span className="font-mono">Chart.toText</span>); nothing is sent
        anywhere.
      </p>
    </div>
  );
}
