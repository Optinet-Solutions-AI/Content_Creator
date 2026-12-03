"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/models";
import { addDays, at, dayLabel, ymd } from "@/lib/dates";
import { PLATFORM_NAME, PLATFORMS, type Platform, type ProjectState, type Stage } from "@/lib/types";
import { AutoPostOption } from "@/components/ComingSoon";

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

/** The panel beside the library for one piece: see it, download it, open it, or share it to a date. */
function Panel({ row, onClose }: { row: Row; onClose: () => void }) {
  const [brief, setBrief] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [platforms, setPlatforms] = useState<Platform[]>(["instagram"]);
  const [day, setDay] = useState(ymd(addDays(new Date(), 1)));
  const [time, setTime] = useState("10:00");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<ProjectState>(`/api/projects/${row.id}`).then(
      (st) => setBrief(st.project.idea || st.project.summary || st.scenes[0]?.shot || ""),
      () => setBrief(""),
    );
  }, [row.id]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const save = (status: "scheduled" | "draft") =>
    run("Saving", async () => {
      if (!platforms.length) throw new Error("Pick at least one place to post.");
      await api("/api/posts", { json: { project_id: row.id, caption, platforms, scheduled_at: at(day, time), status } });
      setDone(status === "scheduled" ? `Scheduled for ${dayLabel(day)} at ${time}.` : "Saved as a draft on the calendar.");
      setSharing(false);
    });

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/40" role="dialog" aria-modal="true" aria-label={row.title} onClick={onClose}>
      <div className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-sheet shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <p className="truncate font-semibold">{row.title}</p>
          <button onClick={onClose} className="text-sm font-medium text-graphite hover:text-ink">
            Close
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid place-items-center rounded-lg bg-ink p-2">
            {row.video && row.kind === "video" ? (
              <video src={row.video} poster={row.cover ?? undefined} controls autoPlay playsInline className="aspect-[9/16] max-h-[52vh] rounded" />
            ) : row.video || row.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={row.video ?? row.cover ?? ""} alt={row.title} className="max-h-[52vh] rounded object-contain" />
            ) : (
              <div className="grid aspect-[9/16] h-64 place-items-center text-sm text-haze">No frames yet</div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {row.video ? (
              <a className="btn btn-plain" href={`${row.video}?download`}>
                Download
              </a>
            ) : (
              <span className="btn btn-plain cursor-default opacity-50" title="Not finished yet">
                Download
              </span>
            )}
            <Link className="btn btn-plain" href={`/v/${row.id}`}>
              Open in editor
            </Link>
          </div>

          {done && (
            <p className="rounded-md bg-ok/10 px-3 py-2 text-sm text-ok">
              {done}{" "}
              <Link href="/calendar" className="font-semibold underline">
                See the calendar
              </Link>
            </p>
          )}

          {!sharing ? (
            <button className="btn btn-go w-full" disabled={!row.video} onClick={() => setSharing(true)}>
              {row.video ? "Share" : "Finish it to share it"}
            </button>
          ) : (
            <div className="space-y-4 rounded-lg border border-line p-4">
              <fieldset>
                <legend className="label">Post to</legend>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => {
                    const on = platforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPlatforms(on ? platforms.filter((x) => x !== p) : [...platforms, p])}
                        className={`rounded-full border px-3 py-1 text-sm font-medium ${on ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite hover:border-ink/40"}`}
                      >
                        {PLATFORM_NAME[p]}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="share-day">
                    Date
                  </label>
                  <input id="share-day" type="date" className="field" value={day} onChange={(e) => setDay(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="share-time">
                    Time
                  </label>
                  <input id="share-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
              </div>
              <div>
                <div className="flex items-end justify-between">
                  <label className="label" htmlFor="share-caption">
                    Caption
                  </label>
                  <button
                    type="button"
                    className="mb-1 text-xs font-semibold text-brand hover:underline"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      run("Writing", async () => {
                        const r = await api<{ caption: string }>("/api/posts/caption", { json: { project_id: row.id, campaign_id: null, platforms, note: "" } });
                        setCaption(r.caption);
                      })
                    }
                  >
                    {busy === "Writing" ? "Writing" : caption ? "Rewrite with AI" : "Write with AI"}
                  </button>
                </div>
                <textarea id="share-caption" rows={5} className="field" value={caption} onChange={(e) => setCaption(e.target.value)} />
              </div>
              <AutoPostOption />
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => save("draft")}>
                  Save as draft
                </button>
                <button className="btn btn-go" disabled={Boolean(busy)} onClick={() => save("scheduled")}>
                  {busy === "Saving" ? "Saving" : "Schedule"}
                </button>
              </div>
            </div>
          )}
          {error && <p className="text-sm text-redo">{error}</p>}

          <div className="space-y-1.5 border-t border-line pt-4 text-sm">
            <p className="font-semibold">Brief</p>
            <p className="text-graphite">{brief === null ? "Loading" : brief || "No brief saved."}</p>
            <p className="pt-2 text-xs text-graphite">
              {row.kind === "image" ? `Image, ${row.shots} versions` : `Video, ${row.shots} shots, ${row.seconds}s`}, {row.video ? "finished" : "in progress"},{" "}
              {row.spent ? `${money(row.spent)} spent` : "nothing spent"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Library() {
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
      <h1 className="text-2xl font-bold tracking-tight">Library</h1>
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
          <Link href="/" className="btn btn-go mt-5">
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
              <button onClick={() => setPlaying(r)} className="group block w-full text-left" aria-label={`Open ${r.title}`}>
                {card}
              </button>
            </li>
          );
        })}
      </ul>

      {playing && <Panel row={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}
