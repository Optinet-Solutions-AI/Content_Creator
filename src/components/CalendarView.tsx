"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { addDays, hm, mondayOf, monthLabel, parseDay, ymd } from "@/lib/dates";
import { PLATFORM_SHORT, type CampaignRow, type PostRow } from "@/lib/types";
import PostEditor, { draftFrom, type Draft, type VideoOption } from "./PostEditor";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STATUS_LABEL = { draft: "Draft", scheduled: "Scheduled", posted: "Posted", skipped: "Skipped" };

function firstOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export default function CalendarView() {
  const params = useSearchParams();
  const router = useRouter();
  const monthParam = params.get("month");
  const [month, setMonth] = useState(() => firstOfMonth(monthParam ? parseDay(`${monthParam}-01`) : new Date()));
  const [filter, setFilter] = useState(params.get("campaign") ?? "");
  const [posts, setPosts] = useState<PostRow[] | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [videos, setVideos] = useState<VideoOption[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const opened = useRef(false);

  const load = useCallback(async () => {
    try {
      const [p, c, v] = await Promise.all([
        api<PostRow[]>("/api/posts"),
        api<CampaignRow[]>("/api/campaigns"),
        api<VideoOption[]>("/api/projects"),
      ]);
      setPosts(p);
      setCampaigns(c);
      setVideos(v);
      setError("");
    } catch (e) {
      setError((e as Error).message);
      setPosts([]);
    }
  }, []);

  // Data arrives from the server after the first paint.
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  // Arriving from a finished video ("Schedule a post") opens a new post for it, tomorrow at 10:00.
  const videoParam = params.get("video");
  useEffect(() => {
    if (opened.current || !videoParam) return;
    opened.current = true;
    setEditing({ project_id: videoParam, campaign_id: null, caption: "", platforms: [], day: ymd(addDays(new Date(), 1)), time: "10:00", status: "draft" });
    router.replace("/calendar");
  }, [videoParam, router]);

  const color = (id: string | null) => campaigns.find((c) => c.id === id)?.color ?? "#8a96a3";
  const shown = (posts ?? []).filter((p) => !filter || p.campaign_id === filter);
  const byDay = new Map<string, PostRow[]>();
  for (const p of shown) {
    const day = ymd(new Date(p.scheduled_at));
    byDay.set(day, [...(byDay.get(day) ?? []), p]);
  }

  const start = mondayOf(month);
  const end = addDays(mondayOf(new Date(month.getFullYear(), month.getMonth() + 1, 0)), 6);
  const days: Date[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  const today = ymd(new Date());

  const inMonth = shown.filter((p) => {
    const d = new Date(p.scheduled_at);
    return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear();
  });
  const count = (s: PostRow["status"]) => inMonth.filter((p) => p.status === s).length;
  const activeCampaign = campaigns.find((c) => c.id === filter);

  return (
    <div className="flex flex-1 flex-col px-5 py-6">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
          <p className="mt-0.5 text-sm text-graphite">
            {posts === null
              ? "Loading"
              : `${monthLabel(month)}: ${count("scheduled")} scheduled, ${count("draft")} drafts, ${count("posted")} posted`}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button className="btn btn-plain px-2.5" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            ‹
          </button>
          <button className="btn btn-plain" onClick={() => setMonth(firstOfMonth(new Date()))}>
            Today
          </button>
          <button className="btn btn-plain px-2.5" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            ›
          </button>
          <span className="ml-2 text-base font-semibold">{monthLabel(month)}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <label className="sr-only" htmlFor="campaign-filter">
            Show campaign
          </label>
          <select id="campaign-filter" className="field w-48" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All posts</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            className="btn btn-go shrink-0"
            onClick={() =>
              setEditing({
                project_id: null,
                campaign_id: filter || null,
                caption: "",
                platforms: activeCampaign?.platforms ?? [],
                day: ymd(addDays(new Date(), 1)),
                time: "10:00",
                status: "draft",
              })
            }
          >
            New post
          </button>
        </div>
      </div>

      {error && <p className="mt-4 rounded-md border border-redo/30 bg-redo/10 px-3 py-2 text-sm text-redo">{error}</p>}

      {activeCampaign && (
        <p className="mt-4 text-sm text-graphite">
          <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: activeCampaign.color }} />
          {activeCampaign.name}, {activeCampaign.starts_on} to {activeCampaign.ends_on}
          {activeCampaign.goal ? `. ${activeCampaign.goal}` : ""}
        </p>
      )}

      <div className="mt-4 overflow-x-auto rounded-lg border border-line bg-sheet">
        <div className="grid min-w-[840px] grid-cols-7">
          {WEEKDAYS.map((w) => (
            <div key={w} className="border-b border-line px-2.5 py-2 text-xs font-medium text-graphite">
              {w}
            </div>
          ))}
          {days.map((d) => {
            const day = ymd(d);
            const out = d.getMonth() !== month.getMonth();
            const list = byDay.get(day) ?? [];
            return (
              <div
                key={day}
                className={`group relative min-h-28 border-b border-r border-line p-1.5 [&:nth-child(7n)]:border-r-0 ${out ? "bg-table/60" : ""}`}
              >
                <div className="flex items-center justify-between px-1">
                  <span
                    className={`grid h-6 min-w-6 place-items-center rounded-full text-xs font-medium ${day === today ? "bg-brand text-white" : out ? "text-graphite/50" : "text-ink"}`}
                  >
                    {d.getDate()}
                  </span>
                  <button
                    onClick={() =>
                      setEditing({
                        project_id: null,
                        campaign_id: filter || null,
                        caption: "",
                        platforms: activeCampaign?.platforms ?? [],
                        day,
                        time: "10:00",
                        status: "draft",
                      })
                    }
                    className="rounded px-1.5 text-sm font-semibold text-graphite opacity-0 hover:bg-table hover:text-ink focus:opacity-100 group-hover:opacity-100"
                    aria-label={`Add a post on ${day}`}
                  >
                    +
                  </button>
                </div>
                <ul className="mt-1 space-y-1">
                  {list.map((p) => (
                    <li key={p.id}>
                      <button
                        onClick={() => setEditing(draftFrom(p))}
                        className={`flex w-full items-center gap-1.5 rounded border-l-[3px] px-1.5 py-1 text-left text-xs hover:bg-table ${p.status === "draft" ? "border-dashed bg-sheet ring-1 ring-line ring-inset" : "bg-table/70"} ${p.status === "posted" ? "opacity-60" : ""} ${p.status === "skipped" ? "line-through opacity-40" : ""}`}
                        style={{ borderLeftColor: color(p.campaign_id) }}
                        title={`${STATUS_LABEL[p.status]}: ${p.project?.title ?? "No video"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.project?.cover && <img src={p.project.cover} alt="" className="h-7 w-4 shrink-0 rounded-sm object-cover" />}
                        <span className="min-w-0">
                          <span className="block font-semibold">
                            {hm(new Date(p.scheduled_at))} {p.platforms.map((x) => PLATFORM_SHORT[x]).join(" ")}
                            {p.status === "posted" ? " ✓" : ""}
                          </span>
                          <span className="block truncate text-graphite">{p.project?.title ?? (p.caption || "No video")}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-graphite">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm bg-table ring-1 ring-line ring-inset" /> Draft: not approved yet
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm bg-[#e4e8ee]" /> Scheduled: approved to go out
        </span>
        <span>Posted: marked done, shown faded with a tick</span>
        <span>
          Posting to the platforms is not connected yet, so scheduled posts are published by hand.{" "}
          <Link href="/campaigns" className="underline">
            Plan a campaign
          </Link>
        </span>
      </div>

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
