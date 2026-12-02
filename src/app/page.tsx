"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/models";
import type { Stage } from "@/lib/types";

interface Row {
  id: string;
  title: string;
  stage: Stage;
  done: boolean;
  shots: number;
  seconds: number;
  spent: number;
  cover: string | null;
  /** The finished file, once it exists: the joined video, or the picked image. */
  video: string | null;
  kind: "video" | "image";
}

type Filter = "all" | "finished" | "progress";

/** Where an unfinished video is up to. It plays here only once its final clips are joined. */
const STAGE_LABEL: Record<Stage, string> = {
  breakdown: "Not finished, step 1 of 4",
  frames: "Not finished, step 2 of 4",
  draft: "Not finished, step 3 of 4",
  final: "Not finished, step 4 of 4",
};

/** A finished video, played over the list, with what to do next. */
function Player({ row, onClose }: { row: Row; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4" role="dialog" aria-modal="true" aria-label={row.title} onClick={onClose}>
      <div className="flex max-h-[94vh] w-full max-w-sm flex-col rounded-lg bg-sheet p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{row.title}</p>
            <p className="text-xs text-graphite">
              {row.kind === "image" ? `Image post, ${row.shots} versions` : `${row.shots} shots, ${row.seconds}s`}, {row.spent ? `${money(row.spent)} spent` : "nothing spent"}
            </p>
          </div>
          <button onClick={onClose} className="text-sm font-medium text-graphite hover:text-ink">
            Close
          </button>
        </div>
        {row.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.video!} alt={row.title} className="max-h-[64vh] w-full rounded bg-ink object-contain" />
        ) : (
          <video src={row.video!} poster={row.cover ?? undefined} controls autoPlay playsInline className="aspect-[9/16] max-h-[64vh] w-full rounded bg-ink" />
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a className="btn btn-go" href={`${row.video}?download`}>
            Download
          </a>
          <a className="btn btn-plain" href={`/calendar?video=${row.id}`}>
            Schedule a post
          </a>
        </div>
        <Link href={`/v/${row.id}?step=final`} className="mt-2 text-center text-xs font-medium text-graphite underline hover:text-ink">
          Open the video&apos;s steps
        </Link>
      </div>
    </div>
  );
}

export default function Videos() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [playing, setPlaying] = useState<Row | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Row[]>("/api/projects").then(setRows, (e) => setError(e.message));
  }, []);

  const finished = rows?.filter((r) => r.video) ?? [];
  const shown = rows?.filter((r) => (filter === "finished" ? r.video : filter === "progress" ? !r.video : true)) ?? [];
  const tabs: [Filter, string, number][] = [
    ["all", "All", rows?.length ?? 0],
    ["finished", "Finished", finished.length],
    ["progress", "In progress", (rows?.length ?? 0) - finished.length],
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Videos and images</h1>
      {error && <p className="mt-4 text-sm text-redo">{error}</p>}

      {rows && rows.length > 0 && (
        <div className="mt-4 flex gap-1 border-b border-line" role="tablist">
          {tabs.map(([f, label, n]) => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${filter === f ? "border-brand text-brand" : "border-transparent text-graphite hover:text-ink"}`}
            >
              {label} <span className="text-graphite">{n}</span>
            </button>
          ))}
        </div>
      )}

      {rows?.length === 0 && (
        <div className="mt-8 max-w-xl rounded-lg border border-dashed border-ink/30 p-8">
          <p className="text-lg font-semibold">Nothing made yet.</p>
          <p className="mt-2 text-sm text-graphite">Pick an ad you like, add your product photo, and approve each frame before any video is paid for.</p>
          <Link href="/new" className="btn btn-go mt-5">
            Make the first video or image
          </Link>
        </div>
      )}
      {rows && rows.length > 0 && shown.length === 0 && (
        <p className="mt-6 text-sm text-graphite">
          {filter === "finished"
            ? "Nothing finished yet. A video is finished once its final clips are joined on step 4; an image post once you pick a version."
            : "Everything is finished."}
        </p>
      )}

      <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {shown.map((r) => {
          const card = (
            <>
              <div className="relative aspect-[9/16] overflow-hidden rounded-md bg-ink">
                {r.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={r.cover}
                    alt=""
                    // Image posts are 4:5 or square, so show them whole rather than cropped to the tall card.
                    className={`h-full w-full transition-opacity group-hover:opacity-85 ${r.kind === "image" ? "bg-[#e4e8ee] object-contain" : "object-cover"}`}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-haze">No frames yet</div>
                )}
                {r.video && (
                  <span className="absolute inset-0 grid place-items-center">
                    {r.kind === "image" ? null : (
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-ink/70 text-lg text-white ring-2 ring-white/80 group-hover:bg-brand" aria-hidden>
                        ▶
                      </span>
                    )}
                  </span>
                )}
              </div>
              <p className="mt-2 truncate text-sm font-semibold">{r.title}</p>
              <p className="text-xs text-graphite">
                {r.kind === "image"
                  ? `Image post, ${r.video ? "finished" : "picking a version"}, ${r.shots} versions`
                  : `${r.video ? "Finished" : STAGE_LABEL[r.stage]}, ${r.shots} shots, ${r.seconds}s`}
              </p>
              <p className="text-xs text-graphite">{r.spent ? `${money(r.spent)} spent` : "Nothing spent"}</p>
            </>
          );
          return (
            <li key={r.id}>
              {r.video ? (
                <button onClick={() => setPlaying(r)} className="group block w-full text-left" aria-label={`${r.kind === "image" ? "View" : "Play"} ${r.title}`}>
                  {card}
                </button>
              ) : (
                <Link href={`/v/${r.id}`} className="group block">
                  {card}
                </Link>
              )}
              {r.video && (
                <Link href={`/v/${r.id}`} className="text-xs font-medium text-brand hover:underline">
                  Open steps
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      {playing && <Player row={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
