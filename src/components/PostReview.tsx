"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PLATFORM_NAME, type Activity, type Brand, type CampaignRow, type Post, type PostRow } from "@/lib/types";

type Tab = "why" | "caption" | "quality" | "activity";

export function QualityChip({ score }: { score: number | null | undefined }) {
  if (score === null || score === undefined) return null;
  const tone = score >= 8 ? "bg-ok/10 text-ok" : score >= 6 ? "bg-film/25 text-ink" : "bg-redo/10 text-redo";
  return <span className={`rounded-sm px-1.5 py-px text-xs font-semibold ${tone}`}>Quality {score}</span>;
}

/** The review window from the This week list: look, read why, fix the caption, check quality, approve. */
export default function PostReview({
  post,
  campaign,
  brand,
  onClose,
  onChanged,
  onEdit,
}: {
  post: PostRow;
  campaign: CampaignRow | undefined;
  brand: (Brand & { logo: string | null }) | null;
  onClose: () => void;
  onChanged: (p: Post) => void;
  onEdit: () => void;
}) {
  const [tab, setTab] = useState<Tab>("why");
  const [view, setView] = useState<"design" | "post">("design");
  const [caption, setCaption] = useState(post.caption);
  const [note, setNote] = useState("");
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const when = new Date(post.scheduled_at);

  useEffect(() => {
    if (tab !== "activity") return;
    let live = true;
    api<Activity[]>(`/api/activity?post_id=${post.id}`).then(
      (a) => live && setActivity(a),
      () => live && setActivity([]),
    );
    return () => {
      live = false;
    };
  }, [tab, post.id]);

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

  const patch = (body: Partial<Post>) =>
    run("Saving", async () => {
      const updated = await api<Post>(`/api/posts/${post.id}`, { method: "PATCH", json: body });
      onChanged(updated);
    });

  const captionChanged = caption !== post.caption;
  const brandName = brand?.name || "your_brand";
  const tabs: [Tab, string][] = [
    ["why", "Why"],
    ["caption", "Caption"],
    ["quality", "Quality"],
    ["activity", "Activity"],
  ];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="review-title" onClick={onClose}>
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg bg-sheet shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="review-title" className="truncate text-base font-bold">
              {post.project?.title ?? "Post without a video"}
            </h2>
            <p className="text-xs text-graphite">
              {when.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              {post.platforms.length ? `, ${post.platforms.map((p) => PLATFORM_NAME[p]).join(", ")}` : ", no platform picked"}
              {campaign ? `, ${campaign.name}` : ""}
            </p>
          </div>
          <button onClick={onClose} className="text-sm font-medium text-graphite hover:text-ink">
            Close
          </button>
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[300px_1fr]">
          <div className="border-b border-line bg-table/60 p-4 md:border-r md:border-b-0">
            <div className="mb-3 flex rounded-md bg-sheet p-0.5 text-sm font-medium ring-1 ring-line">
              {(
                [
                  ["design", post.project?.kind === "image" ? "Image" : "Video"],
                  ["post", "As a post"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  aria-pressed={view === v}
                  className={`flex-1 rounded px-2 py-1 ${view === v ? "bg-brand text-white" : "text-graphite hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {view === "design" ? (
              post.project?.video && post.project.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.project.video} alt="" className="w-full rounded-md bg-ink" />
              ) : post.project?.video ? (
                <video src={post.project.video} poster={post.project.cover ?? undefined} controls playsInline className="aspect-[9/16] w-full rounded-md bg-ink" />
              ) : (
                <div className="aspect-[9/16] w-full overflow-hidden rounded-md bg-ink">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {post.project?.cover && <img src={post.project.cover} alt="" className="h-full w-full object-cover" />}
                </div>
              )
            ) : (
              <div className="overflow-hidden rounded-md bg-sheet text-sm ring-1 ring-line">
                <div className="flex items-center gap-2 px-3 py-2">
                  {brand?.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={brand.logo} alt="" className="h-7 w-7 rounded-full object-contain ring-1 ring-line" />
                  ) : (
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-xs font-bold text-white">{brandName[0]?.toUpperCase()}</span>
                  )}
                  <span className="font-semibold">{brandName}</span>
                </div>
                <div className="aspect-[4/5] bg-ink">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {(post.project?.kind === "image" ? post.project.video : post.project?.cover) && <img src={(post.project?.kind === "image" ? post.project.video : post.project?.cover)!} alt="" className="h-full w-full object-cover" />}
                </div>
                <p className="whitespace-pre-line px-3 py-2.5 text-[13px] leading-snug">
                  <span className="font-semibold">{brandName}</span> {caption || <span className="text-graphite">No caption yet.</span>}
                </p>
              </div>
            )}
            {!post.project && <p className="mt-2 text-xs text-graphite">No video is attached. Use Edit details to pick one.</p>}
          </div>

          <div className="flex min-w-0 flex-col">
            <div className="flex gap-1 border-b border-line px-4 pt-2" role="tablist">
              {tabs.map(([t, label]) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-brand text-brand" : "border-transparent text-graphite hover:text-ink"}`}
                >
                  {label}
                  {t === "quality" && post.quality_score !== null && post.quality_score !== undefined ? ` ${post.quality_score}` : ""}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-4 p-5 text-sm">
              {tab === "why" && (
                <dl className="space-y-3">
                  <div>
                    <dt className="text-xs font-medium text-graphite">Campaign</dt>
                    <dd>{campaign ? campaign.name : "Not part of a campaign"}</dd>
                  </div>
                  {campaign?.goal && (
                    <div>
                      <dt className="text-xs font-medium text-graphite">Goal</dt>
                      <dd>{campaign.goal}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs font-medium text-graphite">Video</dt>
                    <dd>{post.project?.title ?? "None"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-graphite">Goes out</dt>
                    <dd>
                      {when.toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} on{" "}
                      {post.platforms.length ? post.platforms.map((p) => PLATFORM_NAME[p]).join(", ") : "no platform yet"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-graphite">Status</dt>
                    <dd className="capitalize">{post.status}</dd>
                  </div>
                </dl>
              )}

              {tab === "caption" && (
                <>
                  <textarea rows={8} className="field" value={caption} onChange={(e) => setCaption(e.target.value)} aria-label="Caption" />
                  <div className="flex gap-2">
                    <input className="field" placeholder="Note for the AI, e.g. shorter, mention free delivery" value={note} onChange={(e) => setNote(e.target.value)} />
                    <button
                      className="btn btn-plain shrink-0"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        run("Writing", async () => {
                          const r = await api<{ caption: string }>("/api/posts/caption", {
                            json: { project_id: post.project_id, campaign_id: post.campaign_id, platforms: post.platforms, note },
                          });
                          setCaption(r.caption);
                        })
                      }
                    >
                      {busy === "Writing" ? "Writing" : caption ? "Rewrite with AI" : "Write with AI"}
                    </button>
                  </div>
                  <button className="btn btn-go" disabled={!captionChanged || Boolean(busy)} onClick={() => patch({ caption })}>
                    Save caption
                  </button>
                </>
              )}

              {tab === "quality" && (
                <>
                  {post.quality_score === null || post.quality_score === undefined ? (
                    <p className="text-graphite">Not checked yet. The check reads the caption against your brand, the video and the campaign goal.</p>
                  ) : (
                    <>
                      <p className="flex items-baseline gap-2">
                        <span className="text-3xl font-bold">{post.quality_score}</span>
                        <span className="text-graphite">out of 10. {post.quality_score >= 8 ? "Ready to approve." : "Worth fixing first."}</span>
                      </p>
                      {post.quality_notes && (
                        <ul className="list-disc space-y-1 pl-5 text-graphite">
                          {post.quality_notes.split("\n").map((n, i) => (
                            <li key={i}>{n}</li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                  {captionChanged && <p className="text-xs text-redo">Save the caption first; the check reads the saved one.</p>}
                  <button
                    className="btn btn-plain"
                    disabled={Boolean(busy) || captionChanged}
                    onClick={() =>
                      run("Checking", async () => {
                        onChanged(await api<Post>(`/api/posts/${post.id}/quality`, { method: "POST" }));
                      })
                    }
                  >
                    {busy === "Checking" ? "Checking" : post.quality_score === null || post.quality_score === undefined ? "Check quality" : "Check again"}, under $0.01
                  </button>
                </>
              )}

              {tab === "activity" &&
                (activity === null ? (
                  <p className="text-graphite">Loading</p>
                ) : activity.length === 0 ? (
                  <p className="text-graphite">Nothing recorded for this post yet.</p>
                ) : (
                  <ol className="space-y-2">
                    {activity.map((a) => (
                      <li key={a.id} className="flex gap-3">
                        <span className="w-36 shrink-0 text-xs text-graphite">
                          {new Date(a.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span>{a.text}</span>
                      </li>
                    ))}
                  </ol>
                ))}
            </div>
            {error && <p className="px-5 pb-3 text-sm text-redo">{error}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3.5">
          <button className="text-sm font-medium text-graphite underline hover:text-ink" onClick={onEdit}>
            Edit details
          </button>
          <div className="ml-auto flex flex-wrap gap-2">
            {post.status !== "skipped" && post.status !== "posted" && (
              <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => patch({ status: "skipped" })}>
                Skip
              </button>
            )}
            {post.status === "scheduled" || post.status === "skipped" ? (
              <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => patch({ status: "draft" })}>
                Back to draft
              </button>
            ) : null}
            {post.status !== "scheduled" && post.status !== "posted" && (
              <button className="btn btn-go" disabled={Boolean(busy) || captionChanged} onClick={() => patch({ status: "scheduled" })}>
                Approve
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
