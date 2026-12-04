"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { addDays, hm, mondayOf, ymd } from "@/lib/dates";
import { PLATFORM_SHORT, type Brand, type CampaignRow, type Post, type PostRow } from "@/lib/types";
import PostEditor, { draftFrom, type Draft, type VideoOption } from "./PostEditor";
import PostReview, { QualityChip } from "./PostReview";
import WeekPlanner from "./WeekPlanner";

const STATUS: Record<Post["status"], { label: string; cls: string }> = {
  draft: { label: "Needs approval", cls: "bg-film/25 text-ink" },
  scheduled: { label: "Approved", cls: "bg-ok/10 text-ok" },
  posted: { label: "Posted", cls: "bg-table text-graphite" },
  skipped: { label: "Skipped", cls: "bg-table text-graphite line-through" },
};

function weekLabel(start: Date): string {
  const thisWeek = mondayOf(new Date()).getTime();
  if (start.getTime() === thisWeek) return "This week";
  if (start.getTime() === addDays(new Date(thisWeek), 7).getTime()) return "Next week";
  if (start.getTime() === addDays(new Date(thisWeek), -7).getTime()) return "Last week";
  return `Week of ${start.toLocaleDateString(undefined, { day: "numeric", month: "long" })}`;
}

/** Prodo's "This week": every post due in a week, to review and approve. */
export default function WeekView() {
  const [start, setStart] = useState(() => mondayOf(new Date()));
  const [posts, setPosts] = useState<PostRow[] | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [videos, setVideos] = useState<VideoOption[]>([]);
  const [brand, setBrand] = useState<(Brand & { logo: string | null }) | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState("");
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [p, c, v] = await Promise.all([api<PostRow[]>("/api/posts"), api<CampaignRow[]>("/api/campaigns"), api<VideoOption[]>("/api/projects")]);
      setPosts(p);
      setCampaigns(c);
      setVideos(v);
      setError("");
    } catch (e) {
      setError((e as Error).message);
      setPosts([]);
    }
    api<{ brand: (Brand & { logo: string | null }) | null }>("/api/brand").then(
      (r) => setBrand(r.brand),
      () => {},
    );
  }, []);

  // Data arrives from the server after the first paint.
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  const end = addDays(start, 7);
  const week = (posts ?? []).filter((p) => {
    const t = Date.parse(p.scheduled_at);
    return t >= start.getTime() && t < end.getTime();
  });
  const toApprove = week.filter((p) => p.status === "draft");
  const ready = toApprove.filter((p) => p.platforms.length > 0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const campaign = (id: string | null) => campaigns.find((c) => c.id === id);
  const reviewPost = posts?.find((p) => p.id === reviewing) ?? null;

  const replace = (updated: Post) => setPosts((prev) => (prev ?? []).map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));

  async function approveAll() {
    setBusy("Approving");
    setError("");
    try {
      for (const p of ready) replace(await api<Post>(`/api/posts/${p.id}`, { method: "PATCH", json: { status: "scheduled" } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-6">
      {planning && <WeekPlanner weekStart={start} onClose={() => setPlanning(false)} onDone={load} />}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">{weekLabel(start)}</h1>
          <p className="mt-0.5 text-sm text-graphite">
            {start.toLocaleDateString(undefined, { day: "numeric", month: "short" })} to {addDays(start, 6).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.{" "}
            {posts === null
              ? "Loading"
              : `${toApprove.length} to approve, ${week.filter((p) => p.status === "scheduled").length} approved, ${week.filter((p) => p.status === "posted").length} posted.`}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button className="btn btn-plain px-2.5" aria-label="Previous week" onClick={() => setStart(addDays(start, -7))}>
            ‹
          </button>
          <button className="btn btn-plain" onClick={() => setStart(mondayOf(new Date()))}>
            This week
          </button>
          <button className="btn btn-plain px-2.5" aria-label="Next week" onClick={() => setStart(addDays(start, 7))}>
            ›
          </button>
        </div>
        <div className="ml-auto flex gap-2">
          <button className="btn btn-plain" onClick={() => setPlanning(true)}>
            Plan this week for me
          </button>
          <button className="btn btn-go" disabled={!ready.length || Boolean(busy)} onClick={approveAll}>
            {busy || `Approve ${ready.length} ${ready.length === 1 ? "post" : "posts"}`}
          </button>
        </div>
      </div>
      {toApprove.length > ready.length && (
        <p className="mt-2 text-xs text-graphite">
          {toApprove.length - ready.length} {toApprove.length - ready.length === 1 ? "post has" : "posts have"} no platform picked, so Approve all leaves {toApprove.length - ready.length === 1 ? "it" : "them"} for you to open.
        </p>
      )}
      {error && <p className="mt-4 rounded-md border border-redo/30 bg-redo/10 px-3 py-2 text-sm text-redo">{error}</p>}

      {posts !== null && week.length === 0 && !error && (
        <div className="mt-8 max-w-xl rounded-lg border border-dashed border-ink/25 bg-sheet p-6">
          <p className="font-semibold">Nothing planned for this week.</p>
          <p className="mt-1 text-sm text-graphite">Fill a campaign with posts from your finished videos, or add a single post on the calendar.</p>
          <div className="mt-4 flex gap-2">
            <Link href="/campaigns" className="btn btn-go">
              Plan a campaign
            </Link>
            <Link href="/calendar" className="btn btn-plain">
              Open the calendar
            </Link>
          </div>
        </div>
      )}

      <div className="mt-6 space-y-6">
        {days.map((d) => {
          const list = week.filter((p) => ymd(new Date(p.scheduled_at)) === ymd(d));
          if (!list.length) return null;
          return (
            <section key={ymd(d)}>
              <h2 className="text-sm font-semibold">
                {d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
                {ymd(d) === ymd(new Date()) ? <span className="ml-2 font-medium text-brand">Today</span> : null}
              </h2>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((p) => {
                  const c = campaign(p.campaign_id);
                  return (
                    <li key={p.id}>
                      <button onClick={() => setReviewing(p.id)} className="flex w-full gap-3 rounded-lg border border-line bg-sheet p-3 text-left hover:border-ink/30">
                        <div className="h-28 w-16 shrink-0 overflow-hidden rounded bg-ink">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.project?.cover && <img src={p.project.cover} alt="" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-sm px-1.5 py-px text-xs font-semibold ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
                            <QualityChip score={p.quality_score} />
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold">{p.project?.title ?? "No video"}</p>
                          <p className="text-xs text-graphite">
                            {hm(new Date(p.scheduled_at))} {p.platforms.map((x) => PLATFORM_SHORT[x]).join(" ") || "no platform"}
                            {c && (
                              <>
                                {" "}
                                <span className="ml-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: c.color }} /> {c.name}
                              </>
                            )}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs text-graphite">{p.caption || "No caption yet."}</p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {reviewPost && (
        <PostReview
          key={reviewPost.id}
          post={reviewPost}
          campaign={campaign(reviewPost.campaign_id)}
          brand={brand}
          onClose={() => setReviewing(null)}
          onChanged={replace}
          onEdit={() => {
            setEditing(draftFrom(reviewPost));
            setReviewing(null);
          }}
        />
      )}
      {editing && (
        <PostEditor
          initial={editing}
          campaigns={campaigns}
          videos={videos}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}
