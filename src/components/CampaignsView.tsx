"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AutoPostOption } from "@/components/ComingSoon";
import type { VideoOption } from "@/components/PostEditor";
import { api } from "@/lib/api";
import { CAMPAIGN_COLORS, addDays, dayLabel, planDays, ymd } from "@/lib/dates";
import { PLATFORM_NAME, PLATFORMS, type CampaignRow, type Platform } from "@/lib/types";

function PlatformPicker({ value, onChange }: { value: Platform[]; onChange: (v: Platform[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PLATFORMS.map((p) => {
        const on = value.includes(p);
        return (
          <button
            key={p}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== p) : [...value, p])}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${on ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite hover:border-ink/40"}`}
          >
            {PLATFORM_NAME[p]}
          </button>
        );
      })}
    </div>
  );
}

/** Form for a new campaign. */
function NewCampaign({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [startsOn, setStartsOn] = useState(ymd(addDays(new Date(), 1)));
  const [endsOn, setEndsOn] = useState(ymd(addDays(new Date(), 30)));
  const [color, setColor] = useState(CAMPAIGN_COLORS[0]);
  const [platforms, setPlatforms] = useState<Platform[]>(["instagram", "facebook"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/campaigns", { json: { name, goal, starts_on: startsOn, ends_on: endsOn, color, platforms } });
      setName("");
      setGoal("");
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={create} className="space-y-4 rounded-lg border border-line bg-sheet p-5">
      <h2 className="text-base font-bold">New campaign</h2>
      <div>
        <label className="label" htmlFor="c-name">
          Name
        </label>
        <input id="c-name" className="field" placeholder="December flooring sale" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="c-goal">
          Goal
        </label>
        <textarea
          id="c-goal"
          rows={2}
          className="field"
          placeholder="Get showroom visits for the 20% off offer, ends 31 December"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
        <p className="mt-1 text-xs text-graphite">Captions written by AI use this.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="c-start">
            Starts
          </label>
          <input id="c-start" type="date" className="field" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="c-end">
            Ends
          </label>
          <input id="c-end" type="date" className="field" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
        </div>
      </div>
      <fieldset>
        <legend className="label">Usually posts to</legend>
        <PlatformPicker value={platforms} onChange={setPlatforms} />
      </fieldset>
      <fieldset>
        <legend className="label">Colour on the calendar</legend>
        <div className="flex gap-2">
          {CAMPAIGN_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={`h-7 w-7 rounded-full ${color === c ? "ring-2 ring-ink ring-offset-2" : ""}`}
              style={{ background: c }}
            />
          ))}
        </div>
      </fieldset>
      {error && <p className="text-sm text-redo">{error}</p>}
      <button className="btn btn-go w-full" disabled={busy}>
        {busy ? "Creating" : "Create campaign"}
      </button>
    </form>
  );
}

/** Spread finished videos over a campaign's dates as draft posts. */
function PlanDialog({ campaign, videos, onClose }: { campaign: CampaignRow; videos: VideoOption[]; onClose: () => void }) {
  const router = useRouter();
  const finished = videos.filter((v) => v.done);
  const [picked, setPicked] = useState<string[]>(finished.map((v) => v.id));
  const [perWeek, setPerWeek] = useState(3);
  const [time, setTime] = useState("10:00");
  const [platforms, setPlatforms] = useState<Platform[]>(campaign.platforms);
  const [captions, setCaptions] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const slots = planDays(campaign.starts_on, campaign.ends_on, perWeek, time);

  async function plan() {
    setError("");
    try {
      const written = new Map<string, string>();
      if (captions) {
        for (const [i, id] of picked.entries()) {
          setBusy(`Writing caption ${i + 1} of ${picked.length}`);
          const { caption } = await api<{ caption: string }>("/api/posts/caption", { json: { project_id: id, campaign_id: campaign.id, platforms } });
          written.set(id, caption);
        }
      }
      setBusy("Adding posts");
      const posts = slots.map((scheduled_at, i) => {
        const project_id = picked[i % picked.length];
        return { project_id, campaign_id: campaign.id, platforms, scheduled_at, caption: written.get(project_id) ?? "", status: "draft" };
      });
      await api("/api/posts", { json: posts });
      router.push(`/calendar?campaign=${campaign.id}&month=${ymd(new Date(slots[0])).slice(0, 7)}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }

  const ready = picked.length > 0 && slots.length > 0 && platforms.length > 0;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="plan-title" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg bg-sheet shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 id="plan-title" className="text-base font-bold">
            Fill the calendar for {campaign.name}
          </h2>
          <button onClick={onClose} className="text-sm font-medium text-graphite hover:text-ink">
            Close
          </button>
        </div>
        <div className="space-y-5 p-5">
          <fieldset>
            <legend className="label">Videos to post, in turn</legend>
            {finished.length === 0 ? (
              <p className="text-sm text-graphite">
                No finished videos yet. Finish one first, then come back.{" "}
                <Link href="/new" className="underline">
                  Make a video
                </Link>
              </p>
            ) : (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {finished.map((v) => {
                  const on = picked.includes(v.id);
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPicked(on ? picked.filter((x) => x !== v.id) : [...picked, v.id])}
                        className={`block w-full overflow-hidden rounded-md text-left ring-2 ${on ? "ring-brand" : "ring-transparent opacity-60"}`}
                      >
                        <div className="aspect-[9/16] bg-ink">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {v.cover && <img src={v.cover} alt="" className="h-full w-full object-cover" />}
                        </div>
                        <span className="block truncate px-1 py-1 text-xs font-medium">{v.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="p-week">
                Posts a week
              </label>
              <select id="p-week" className="field" value={perWeek} onChange={(e) => setPerWeek(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="p-time">
                Time of day
              </label>
              <input id="p-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <fieldset>
            <legend className="label">Post to</legend>
            <PlatformPicker value={platforms} onChange={setPlatforms} />
          </fieldset>
          <AutoPostOption />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />
            <span>
              Write a caption for each video with AI
              <span className="block text-xs text-graphite">One caption per video, reused each time it posts. Less than a cent each.</span>
            </span>
          </label>
          <p className="rounded-md bg-table px-3 py-2 text-sm">
            {slots.length
              ? `Adds ${slots.length} draft posts, from ${dayLabel(ymd(new Date(slots[0])))} to ${dayLabel(ymd(new Date(slots[slots.length - 1])))}. Nothing goes out until you open each post and schedule it.`
              : "No dates left in this campaign. Move its end date later."}
          </p>
          {error && <p className="text-sm text-redo">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">
          <button className="btn btn-plain" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-go" disabled={!ready || Boolean(busy)} onClick={plan}>
            {busy || `Add ${slots.length} draft posts`}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CampaignsView() {
  const [campaigns, setCampaigns] = useState<CampaignRow[] | null>(null);
  const [videos, setVideos] = useState<VideoOption[]>([]);
  const [planning, setPlanning] = useState<CampaignRow | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [c, v] = await Promise.all([api<CampaignRow[]>("/api/campaigns"), api<VideoOption[]>("/api/projects")]);
      setCampaigns(c);
      setVideos(v);
    } catch (e) {
      setError((e as Error).message);
      setCampaigns([]);
    }
  }, []);

  // Data arrives from the server after the first paint.
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  const today = ymd(new Date());
  const state = (c: CampaignRow) => (c.ends_on < today ? "Ended" : c.starts_on > today ? "Starts soon" : "Running");

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-6 lg:grid-cols-[1fr_340px]">
      <section>
        <h1 className="text-2xl font-bold tracking-tight">Campaigns</h1>
        <p className="mt-1 text-sm text-graphite">A campaign is a stretch of dates with one goal. Fill it with posts from your finished videos, then approve each post on the calendar.</p>
        {error && <p className="mt-4 rounded-md border border-redo/30 bg-redo/10 px-3 py-2 text-sm text-redo">{error}</p>}
        {campaigns?.length === 0 && !error && <p className="mt-6 text-sm text-graphite">No campaigns yet. Create the first one with the form.</p>}
        <ul className="mt-5 space-y-3">
          {campaigns?.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-line bg-sheet p-4">
              <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: c.color }} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-graphite">
                  {state(c)}, {dayLabel(c.starts_on)} to {dayLabel(c.ends_on)}, {c.posts} {c.posts === 1 ? "post" : "posts"}
                  {c.platforms.length ? `, ${c.platforms.map((p) => PLATFORM_NAME[p]).join(", ")}` : ""}
                </p>
                {c.goal && <p className="mt-0.5 truncate text-sm text-graphite">{c.goal}</p>}
              </div>
              <div className="flex gap-2">
                <Link href={`/calendar?campaign=${c.id}&month=${(c.starts_on > today ? c.starts_on : today).slice(0, 7)}`} className="btn btn-plain">
                  Open in calendar
                </Link>
                <button className="btn btn-go" onClick={() => setPlanning(c)}>
                  Fill with posts
                </button>
                <button
                  className="px-1 text-sm font-medium text-graphite underline hover:text-redo"
                  onClick={async () => {
                    if (!window.confirm(`Delete "${c.name}"? Its posts stay on the calendar without a campaign.`)) return;
                    try {
                      await api(`/api/campaigns/${c.id}`, { method: "DELETE" });
                      load();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <aside>
        <NewCampaign onCreated={load} />
      </aside>
      {planning && <PlanDialog campaign={planning} videos={videos} onClose={() => setPlanning(null)} />}
    </div>
  );
}
