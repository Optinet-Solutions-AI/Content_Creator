"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { AutoPostOption } from "./ComingSoon";
import { at, hm, ymd } from "@/lib/dates";
import { PLATFORM_NAME, PLATFORMS, type CampaignRow, type Platform, type Post } from "@/lib/types";

export interface VideoOption {
  id: string;
  title: string;
  done: boolean;
  cover: string | null;
}

/** What the editor works on: an existing post (with id) or a new one. */
export interface Draft {
  id?: string;
  project_id: string | null;
  campaign_id: string | null;
  caption: string;
  platforms: Platform[];
  day: string;
  time: string;
  status: Post["status"];
}

export function draftFrom(post: Post): Draft {
  const d = new Date(post.scheduled_at);
  return {
    id: post.id,
    project_id: post.project_id,
    campaign_id: post.campaign_id,
    caption: post.caption,
    platforms: post.platforms,
    day: ymd(d),
    time: hm(d),
    status: post.status,
  };
}

/** The dialog for adding or changing one post on the calendar. */
export default function PostEditor({
  initial,
  campaigns,
  videos,
  onClose,
  onSaved,
}: {
  initial: Draft;
  campaigns: CampaignRow[];
  videos: VideoOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));
  const video = videos.find((v) => v.id === d.project_id);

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

  const save = (status: Post["status"]) =>
    run("Saving", async () => {
      const body = {
        project_id: d.project_id,
        campaign_id: d.campaign_id,
        caption: d.caption,
        platforms: d.platforms,
        scheduled_at: at(d.day, d.time),
        status,
      };
      if (d.id) await api(`/api/posts/${d.id}`, { method: "PATCH", json: body });
      else await api("/api/posts", { json: body });
      onSaved();
    });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="post-title" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-sheet shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 id="post-title" className="text-base font-bold">
            {d.id ? "Edit post" : "New post"}
          </h2>
          <button onClick={onClose} className="text-sm font-medium text-graphite hover:text-ink">
            Close
          </button>
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-[160px_1fr]">
          <div>
            <div className="aspect-[9/16] w-full overflow-hidden rounded-md bg-ink">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {video?.cover ? <img src={video.cover} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center px-3 text-center text-xs text-haze">No video picked</div>}
            </div>
            {video && !video.done && <p className="mt-1.5 text-xs text-redo">This video is not finished yet.</p>}
          </div>

          <div className="space-y-4">
            <div>
              <label className="label" htmlFor="post-video">
                Video
              </label>
              <select id="post-video" className="field" value={d.project_id ?? ""} onChange={(e) => set({ project_id: e.target.value || null })}>
                <option value="">No video</option>
                {videos.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title}
                    {v.done ? "" : " (not finished)"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="post-campaign">
                Campaign
              </label>
              <select
                id="post-campaign"
                className="field"
                value={d.campaign_id ?? ""}
                onChange={(e) => {
                  const c = campaigns.find((x) => x.id === e.target.value);
                  set({ campaign_id: e.target.value || null, platforms: d.platforms.length || !c ? d.platforms : c.platforms });
                }}
              >
                <option value="">No campaign</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <fieldset>
              <legend className="label">Post to</legend>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map((p) => {
                  const on = d.platforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ platforms: on ? d.platforms.filter((x) => x !== p) : [...d.platforms, p] })}
                      className={`rounded-full border px-3 py-1 text-sm font-medium ${on ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite hover:border-ink/40"}`}
                    >
                      {PLATFORM_NAME[p]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <AutoPostOption />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="post-day">
                  Date
                </label>
                <input id="post-day" type="date" className="field" value={d.day} onChange={(e) => set({ day: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="post-time">
                  Time
                </label>
                <input id="post-time" type="time" className="field" value={d.time} onChange={(e) => set({ time: e.target.value })} />
              </div>
            </div>

            <div>
              <div className="flex items-end justify-between gap-2">
                <label className="label" htmlFor="post-caption">
                  Caption
                </label>
                <span className="mb-1 text-xs text-graphite">{d.caption.length} characters</span>
              </div>
              <textarea id="post-caption" rows={6} className="field" value={d.caption} onChange={(e) => set({ caption: e.target.value })} />
              <div className="mt-2 flex gap-2">
                <input className="field" placeholder="Optional note for the AI, e.g. mention free delivery" value={note} onChange={(e) => setNote(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-plain shrink-0"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    run("Writing", async () => {
                      const { caption } = await api<{ caption: string }>("/api/posts/caption", {
                        json: { project_id: d.project_id, campaign_id: d.campaign_id, platforms: d.platforms, note },
                      });
                      set({ caption });
                    })
                  }
                >
                  {busy === "Writing" ? "Writing" : d.caption ? "Rewrite with AI" : "Write with AI"}
                </button>
              </div>
              <p className="mt-1 text-xs text-graphite">Less than a cent per caption.</p>
            </div>
          </div>
        </div>

        {error && <p className="px-5 pb-3 text-sm text-redo">{error}</p>}

        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3.5">
          {d.id && (
            <button
              className="text-sm font-medium text-graphite underline hover:text-redo"
              disabled={Boolean(busy)}
              onClick={() => {
                if (!window.confirm("Delete this post?")) return;
                run("Deleting", async () => {
                  await api(`/api/posts/${d.id}`, { method: "DELETE" });
                  onSaved();
                });
              }}
            >
              Delete post
            </button>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            {d.id && d.status !== "posted" && (
              <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => save("posted")}>
                Mark as posted
              </button>
            )}
            <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => save("draft")}>
              Save as draft
            </button>
            <button className="btn btn-go" disabled={Boolean(busy)} onClick={() => save(d.status === "posted" ? "posted" : "scheduled")}>
              {d.status === "posted" ? "Save" : "Schedule"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
