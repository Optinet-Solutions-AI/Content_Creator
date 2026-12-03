"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, inBatches } from "@/lib/api";
import {
  IMAGE_MODELS,
  VIDEO_MODELS,
  clipCost,
  draftResolution,
  finalResolution,
  imageModel,
  money,
  resolutionsOf,
  videoModel,
  type VideoModel,
} from "@/lib/models";
import { STAGES, type Connections, type JobKind, type ProjectState, type Scene, type Stage } from "@/lib/types";
import ImageStudio from "./ImageStudio";
import ReelPlayer from "./ReelPlayer";
import SwipeReview from "./SwipeReview";

const STEP_NAME: Record<Stage, string> = { breakdown: "Shot list", frames: "Frames", draft: "Draft", final: "Final" };
const file = (path: string | null) => (path ? `/api/files/${path}` : undefined);

function videoConnected(m: VideoModel, c: Connections): boolean {
  if (m.via === "kling") return c.kling;
  if (m.via === "byteplus") return c.byteplus;
  if (m.via === "sand") return c.sand;
  if (m.via === "mac-mini") return c.macMini;
  return true;
}

export default function Studio() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<ProjectState | null>(null);
  const [conn, setConn] = useState<Connections | null>(null);
  // ?step=frames opens a video on that step, so a link can point at the thing to approve.
  const step = useSearchParams().get("step") as Stage | null;
  // ?auto=frames (from Create): once the storyboard is written, go straight on and make the frames.
  const auto = useSearchParams().get("auto") === "frames";
  const [view, setView] = useState<Stage | null>(step && STAGES.includes(step) ? step : null);
  const [busy, setBusy] = useState("");
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const started = useRef(false);

  const load = useCallback(() => api<ProjectState>(`/api/projects/${id}`).then(setState), [id]);

  const run = useCallback(async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }, []);

  // First load. A brand new video has no shots yet, so read it straight away.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api<Connections>("/api/connections").then(setConn, () => {});
    api<ProjectState>(`/api/projects/${id}`).then(
      (s) => {
        setState(s);
        if (s.project.kind !== "image" && !s.scenes.length && !s.jobs.some((j) => j.kind === "analysis")) {
          run("Planning the video", async () => {
            let next = await api<ProjectState>(`/api/projects/${id}/analyze`, { method: "POST" });
            setState(next);
            if (!auto) return;
            next = await api<ProjectState>(`/api/projects/${id}`, { method: "PATCH", json: { stage: "frames" } });
            setState(next);
            setView("frames");
            await inBatches(next.scenes, 3, async (sc) => {
              setPending((prev) => new Set(prev).add(sc.id));
              try {
                setState(await api<ProjectState>(`/api/scenes/${sc.id}/frame`, { json: {} }));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setPending((prev) => {
                  const after = new Set(prev);
                  after.delete(sc.id);
                  return after;
                });
              }
            });
            // Like a swipe app: go through the new frames one by one.
            setReviewing(true);
          });
        }
      },
      (e) => setError(e.message),
    );
  }, [id, run, auto]);

  // While anything is being made, look again every few seconds.
  const working = state?.scenes.some((s) => [s.frame_status, s.draft_status, s.final_status].includes("working")) ?? false;
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => load().catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [working, load]);

  if (!state || !conn) {
    return <p className="px-5 py-8 text-sm text-graphite">{error || "Opening the video"}</p>;
  }
  if (state.project.kind === "image") return <ImageStudio initial={state} conn={conn} />;

  const { project: p, scenes, jobs } = state;
  const reached = STAGES.indexOf(p.stage);
  const current = view && STAGES.indexOf(view) <= reached ? view : p.stage;
  const frameM = imageModel(p.frame_model);
  const draftM = videoModel(p.draft_model);
  const finalM = videoModel(p.final_model);
  const dRes = draftResolution(draftM);
  const fRes = finalResolution(finalM, p.final_resolution);
  const spent = (...kinds: JobKind[]) => jobs.filter((j) => kinds.includes(j.kind)).reduce((n, j) => n + j.cost, 0);
  const totalSeconds = scenes.reduce((n, s) => n + s.duration, 0);

  const mark = (sceneId: string, on: boolean) =>
    setPending((prev) => {
      const next = new Set(prev);
      if (on) next.add(sceneId);
      else next.delete(sceneId);
      return next;
    });

  const patchProject = async (patch: object) => setState(await api<ProjectState>(`/api/projects/${id}`, { method: "PATCH", json: patch }));
  const patchScene = async (sceneId: string, patch: object) =>
    setState(await api<ProjectState>(`/api/scenes/${sceneId}`, { method: "PATCH", json: patch }));

  async function frames(list: Scene[], note?: string) {
    await inBatches(list, 3, async (s) => {
      mark(s.id, true);
      try {
        setState(await api<ProjectState>(`/api/scenes/${s.id}/frame`, { json: { note } }));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        mark(s.id, false);
      }
    });
    await load();
  }

  async function clips(list: Scene[], stage: "draft" | "final") {
    await inBatches(list, 3, async (s) => {
      mark(s.id, true);
      try {
        setState(await api<ProjectState>(`/api/scenes/${s.id}/clip`, { json: { stage } }));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        mark(s.id, false);
      }
    });
    await load();
  }

  const goTo = async (stage: Stage) => {
    if (STAGES.indexOf(stage) > reached) await patchProject({ stage });
    setView(stage);
  };

  const noFrame = scenes.filter((s) => !s.frame_path);
  const toReview = scenes.filter((s) => s.frame_path && s.frame_status === "ready" && !pending.has(s.id));
  const allApproved = scenes.length > 0 && scenes.every((s) => s.frame_status === "approved");
  const allDrafts = scenes.length > 0 && scenes.every((s) => s.draft_path && s.draft_status !== "working");
  const allFinals = scenes.length > 0 && scenes.every((s) => s.final_path && s.final_status !== "working");
  const framesCost = noFrame.length * frameM.rate;
  const draftCost = scenes.reduce((n, s) => n + clipCost(draftM, dRes, s.duration), 0);
  const finalCost = scenes.reduce((n, s) => n + clipCost(finalM, fRes, s.duration), 0);

  const videoOptions = (res: (m: VideoModel) => string) =>
    VIDEO_MODELS.map((m) => {
      const ok = videoConnected(m, conn);
      const rate = m.rates[res(m) as keyof typeof m.rates] ?? 0;
      return (
        <option key={m.id} value={m.id} disabled={!ok}>
          {m.name}, {rate ? `$${rate.toFixed(3)}/s` : "free"} at {res(m)}
          {ok ? "" : m.via === "mac-mini" ? " (not connected yet)" : " (needs a key)"}
        </option>
      );
    });

  const reel = (stage: "draft" | "final") =>
    scenes.filter((s) => s[`${stage}_path`]).map((s) => ({ src: file(s[`${stage}_path`])!, seconds: s.duration }));

  return (
    <div className="flex flex-1 flex-col">
      {reviewing && toReview.length > 0 && (
        <SwipeReview
          items={toReview.map((s) => ({ id: s.id, src: file(s.frame_path)!, title: `Shot ${s.idx + 1} of ${scenes.length}`, caption: s.shot, shape: "aspect-[9/16]" }))}
          keepLabel="Approve"
          dropLabel="Redo"
          dropHint={`Redo makes a new frame for about ${money(frameM.rate)}. Type what to change first, or leave it empty for a fresh try.`}
          onKeep={(sid) => patchScene(sid, { approve: "frame" }).catch((e) => setError((e as Error).message))}
          onDrop={(sid, note) => {
            const sc = scenes.find((x) => x.id === sid);
            return sc ? frames([sc], note) : undefined;
          }}
          onClose={() => setReviewing(false)}
          done={(kept, dropped) => (dropped ? `Approved ${kept}. ${dropped} being redone: review them when they are ready.` : `All ${kept} approved. Make the draft next.`)}
        />
      )}
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3 border-b border-line bg-sheet px-5 py-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight">{p.title}</h1>
          <p className="text-xs text-graphite">
            {scenes.length} shots, {totalSeconds}s, {spent("analysis", "frame", "draft", "final", "join") ? `${money(spent("analysis", "frame", "draft", "final", "join"))} spent` : "nothing spent yet"}
          </p>
        </div>
        <button
          className="order-last ml-auto text-xs font-medium text-graphite underline hover:text-redo"
          onClick={() => {
            if (!window.confirm(`Delete "${p.title}" and everything made for it?`)) return;
            run("Deleting", async () => {
              await api(`/api/projects/${id}`, { method: "DELETE" });
              router.push("/library");
            });
          }}
        >
          Delete video
        </button>
        <ol className="flex gap-1.5">
          {STAGES.map((s, i) => (
            <li key={s}>
              <button
                disabled={i > reached}
                onClick={() => setView(s)}
                aria-current={current === s ? "step" : undefined}
                className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold disabled:text-graphite/50 ${current === s ? "bg-ink text-white" : "hover:bg-table"}`}
              >
                <span className={`grid h-5 w-5 place-items-center rounded-full text-xs ${current === s ? "bg-brand text-white" : i <= reached ? "bg-ink/10" : "bg-ink/5"}`}>
                  {i + 1}
                </span>
                {STEP_NAME[s]}
              </button>
            </li>
          ))}
        </ol>
      </div>

      {(error || p.error) && (
        <p role="alert" className="border-b border-redo/30 bg-redo/10 px-5 py-2 text-sm text-redo">
          {error || p.error}
        </p>
      )}

      <div className="flex flex-1 flex-col lg:flex-row">
        <section className="min-w-0 flex-1">
          {current === "breakdown" && p.summary && (
            <p className={`max-w-3xl px-5 pt-4 text-sm ${p.summary_is_demo ? "text-redo" : "text-graphite"}`}>{p.summary}</p>
          )}
          {busy && !scenes.length && <p className="developing px-5 py-10 text-sm font-medium">{busy}. This takes up to a minute.</p>}

          <div className="overflow-x-auto pt-4">
            <div className="inline-flex min-w-full flex-col">
              {/* The strip of film: one tile per shot. */}
              <div className="on-film flex gap-3 bg-ink px-5 py-4">
                {scenes.map((s) => (
                  <div key={s.id} className="w-56 shrink-0">
                    <div className="mb-1.5 flex justify-between text-xs font-medium text-haze">
                      <span>Shot {s.idx + 1}</span>
                      <span>{s.duration}s</span>
                    </div>
                    <Tile scene={s} view={current} making={pending.has(s.id)} />
                  </div>
                ))}
                {current === "breakdown" && scenes.length > 0 && (
                  <button
                    onClick={() => run("Adding a shot", async () => setState(await api<ProjectState>(`/api/projects/${id}/scenes`, { method: "POST" })))}
                    className="mt-[22px] grid aspect-[9/16] w-56 shrink-0 place-items-center rounded border border-dashed border-white/30 text-sm font-medium text-haze hover:border-white/70 hover:text-white"
                  >
                    Add a shot
                  </button>
                )}
              </div>

              {/* What you can do to each shot at this step. */}
              <div className="flex gap-3 px-5 py-4">
                {scenes.map((s) => (
                  <div key={s.id} className="w-56 shrink-0 space-y-2">
                    {current === "breakdown" && <ShotFields scene={s} save={(patch) => patchScene(s.id, patch)} remove={() => run("Removing", async () => setState(await api<ProjectState>(`/api/scenes/${s.id}`, { method: "DELETE" })))} />}
                    {current === "frames" && (
                      <FrameControls
                        scene={s}
                        cost={frameM.rate}
                        making={pending.has(s.id)}
                        approve={(on) => patchScene(s.id, { approve: "frame", approved: on })}
                        redo={(note) => frames([s], note)}
                      />
                    )}
                    {(current === "draft" || current === "final") && (
                      <ClipControls
                        scene={s}
                        stage={current}
                        cost={current === "draft" ? clipCost(draftM, dRes, s.duration) : clipCost(finalM, fRes, s.duration)}
                        making={pending.has(s.id)}
                        redo={() => clips([s], current)}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <aside className="w-full shrink-0 space-y-6 border-t border-line bg-sheet p-5 lg:w-80 lg:border-l lg:border-t-0">
          {current === "breakdown" && p.source_path && (
            <details open className="group">
              <summary className="cursor-pointer text-sm font-bold">The video you are copying</summary>
              <video src={file(p.source_path)} controls playsInline preload="metadata" className="mt-2 max-h-[50vh] w-full rounded bg-ink" />
            </details>
          )}
          {current === "breakdown" && (
            <Step
              title="Check the shot list"
              body="Edit what each shot shows until it describes your video. Frames are made from these words, and a frame costs cents, so fix the plan here first."
            >
              {/* Filled in from the photos when left blank on the form. Keyed so they refresh when the shot list is redone. */}
              <div>
                <label className="label" htmlFor="product-name">
                  Product
                </label>
                <input
                  id="product-name"
                  key={`name-${p.product_name}`}
                  className="field"
                  defaultValue={p.product_name}
                  placeholder="Name it, so shots can refer to it"
                  onBlur={(e) => e.target.value !== p.product_name && patchProject({ product_name: e.target.value }).catch(() => {})}
                />
              </div>
              <div>
                <label className="label" htmlFor="product-notes">
                  What must stay true about it
                </label>
                <textarea
                  id="product-notes"
                  key={`notes-${p.product_notes}`}
                  rows={3}
                  className="field"
                  defaultValue={p.product_notes}
                  placeholder="Floor length, loose sleeves, mustard cotton"
                  onBlur={(e) => e.target.value !== p.product_notes && patchProject({ product_notes: e.target.value }).catch(() => {})}
                />
                <p className="mt-1 text-xs text-graphite">This goes into every frame. Correct it if a detail is wrong or missing.</p>
              </div>
              <label className="label" htmlFor="frame-model">
                Frames made by
              </label>
              <select id="frame-model" className="field" value={p.frame_model} onChange={(e) => patchProject({ frame_model: e.target.value })}>
                {IMAGE_MODELS.map((m) => {
                  const ok = m.via === "gemini" ? conn.gemini : m.via === "openai" ? conn.openai : true;
                  return (
                    <option key={m.id} value={m.id} disabled={!ok}>
                      {m.name}, {m.rate ? `$${m.rate.toFixed(3)} a frame` : "free"}
                      {ok ? "" : " (needs a key)"}
                    </option>
                  );
                })}
              </select>
              <p className="text-xs text-graphite">{frameM.note}</p>
              <button
                className="btn btn-go w-full"
                disabled={Boolean(busy) || !scenes.length}
                onClick={() =>
                  run("Making frames", async () => {
                    await goTo("frames");
                    await frames(noFrame);
                  })
                }
              >
                {noFrame.length ? `Make ${noFrame.length} frames, ${framesCost ? `about ${money(framesCost)}` : "free"}` : "Go to the frames"}
              </button>
              {p.source_path || p.idea ? (
                <button
                  className="btn btn-plain w-full"
                  disabled={Boolean(busy)}
                  onClick={() => run("Reading the video", async () => setState(await api<ProjectState>(`/api/projects/${id}/analyze`, { method: "POST" })))}
                >
                  {busy === "Reading the video" ? "Reading" : "Start the shot list over"}
                </button>
              ) : null}
            </Step>
          )}

          {current === "frames" && (
            <Step
              title="Approve every frame"
              body="Each frame is the first picture of its clip. If the product is wrong here it will be wrong in the video, so fix it now while a redo costs cents."
            >
              <button className="btn btn-go w-full" disabled={!toReview.length} onClick={() => setReviewing(true)}>
                {toReview.length ? `Review ${toReview.length} frames one by one` : "Every frame is reviewed"}
              </button>
              <button
                className="btn btn-plain w-full"
                disabled={Boolean(busy) || allApproved}
                onClick={() =>
                  run("Approving", async () => {
                    for (const s of scenes) if (s.frame_path && s.frame_status !== "approved") await patchScene(s.id, { approve: "frame" });
                  })
                }
              >
                Approve all frames
              </button>
              <label className="label" htmlFor="draft-model">
                Draft made by
              </label>
              <select id="draft-model" className="field" value={p.draft_model} onChange={(e) => patchProject({ draft_model: e.target.value })}>
                {videoOptions((m) => draftResolution(m))}
              </select>
              <p className="text-xs text-graphite">{draftM.note}</p>
              <button
                className="btn btn-go w-full"
                disabled={Boolean(busy) || !allApproved}
                onClick={() =>
                  run("Making the draft", async () => {
                    await goTo("draft");
                    await clips(scenes, "draft");
                  })
                }
              >
                Make the draft, {draftCost ? `about ${money(draftCost)}` : "free"}
              </button>
              {!allApproved && <p className="text-xs text-graphite">Approve all {scenes.length} frames to unlock the draft.</p>}
            </Step>
          )}

          {current === "draft" && (
            <Step
              title="Check the draft"
              body={`A rough ${dRes} version to judge movement and pace. The final is made again from the same frames, so expect the same shots with slightly different motion.`}
            >
              <ReelPlayer clips={reel("draft")} />
              <label className="label" htmlFor="final-model">
                Final made by
              </label>
              <select id="final-model" className="field" value={p.final_model} onChange={(e) => patchProject({ final_model: e.target.value })}>
                {videoOptions((m) => finalResolution(m, p.final_resolution))}
              </select>
              <label className="label" htmlFor="final-res">
                Final quality
              </label>
              <select id="final-res" className="field" value={fRes} onChange={(e) => patchProject({ final_resolution: e.target.value })}>
                {resolutionsOf(finalM).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button
                className="btn btn-go w-full"
                disabled={Boolean(busy) || !allDrafts}
                onClick={() =>
                  run("Making the final", async () => {
                    await goTo("final");
                    await clips(scenes, "final");
                  })
                }
              >
                Make the final, {finalCost ? `about ${money(finalCost)}` : "free"}
              </button>
              {!allDrafts && <p className="text-xs text-graphite">Waiting for every draft clip to finish.</p>}
            </Step>
          )}

          {current === "final" && (
            <Step
              title={p.final_path ? "Finished video" : "Join the final clips"}
              body={
                p.final_path
                  ? "Silent, with your logo in the corner. Add music and captions when you post it."
                  : "Watch the clips through. When they are right, join them into one video. Joining is free."
              }
            >
              {p.final_path ? (
                <>
                  <video src={file(p.final_path)} controls playsInline className="aspect-[9/16] w-full rounded bg-ink" />
                  <a className="btn btn-go w-full" href={`${file(p.final_path)}?download`}>
                    Download the video
                  </a>
                  <a className="btn btn-plain w-full" href={`/calendar?video=${p.id}`}>
                    Schedule a post
                  </a>
                </>
              ) : (
                <ReelPlayer clips={reel("final")} />
              )}
              <button
                className={`btn w-full ${p.final_path ? "btn-plain" : "btn-go"}`}
                disabled={Boolean(busy) || !allFinals}
                onClick={() => run("Joining", async () => setState(await api<ProjectState>(`/api/projects/${id}/join`, { method: "POST" })))}
              >
                {busy === "Joining" ? "Joining" : p.final_path ? "Join again" : "Join into one video"}
              </button>
              {!allFinals && <p className="text-xs text-graphite">Waiting for every final clip to finish.</p>}
            </Step>
          )}

          <div>
            <h2 className="text-sm font-bold">Spent on this video</h2>
            <dl className="mt-2 space-y-1 text-sm">
              {(
                [
                  ["Reading the video", spent("analysis")],
                  [`Frames, ${jobs.filter((j) => j.kind === "frame" && j.status === "succeeded").length} made`, spent("frame")],
                  [`Draft clips, ${jobs.filter((j) => j.kind === "draft" && j.status === "succeeded").length} made`, spent("draft")],
                  [`Final clips, ${jobs.filter((j) => j.kind === "final" && j.status === "succeeded").length} made`, spent("final")],
                ] as [string, number][]
              ).map(([label, amount]) => (
                <div key={label} className="flex justify-between">
                  <dt className="text-graphite">{label}</dt>
                  <dd>{amount ? money(amount) : "$0"}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-line pt-1 font-bold">
                <dt>Total</dt>
                <dd>{money(spent("analysis", "frame", "draft", "final")).replace("Free", "$0")}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-graphite">Worked out from each maker&apos;s list price. Their invoice is the exact figure.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Step({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5">
      <h2 className="text-base font-bold">{title}</h2>
      <p className="text-sm text-graphite">{body}</p>
      {children}
    </div>
  );
}

/** The picture or clip for one shot on the film strip. */
function Tile({ scene: s, view, making }: { scene: Scene; view: Stage; making: boolean }) {
  const frame = file(s.frame_path);
  const ref = file(s.ref_path);
  const shape = "relative aspect-[9/16] w-full overflow-hidden rounded bg-[#0c141b]";
  const box = `${shape} ring-1 ring-white/10`;

  if (view === "breakdown") {
    return (
      <div className={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {ref ? <img src={ref} alt={`Shot ${s.idx + 1} in the original`} className="h-full w-full object-cover" /> : <Empty>No picture yet</Empty>}
      </div>
    );
  }

  if (view === "frames") {
    const busy = making || s.frame_status === "working";
    return (
      <div className={s.frame_status === "approved" ? `${shape} ring-2 ring-ok` : box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {frame && <img src={frame} alt={`Frame for shot ${s.idx + 1}`} className={`h-full w-full object-cover ${busy ? "opacity-30" : ""}`} />}
        {busy && <Empty pulse>Making the frame</Empty>}
        {!frame && !busy && <Empty>{s.frame_status === "failed" ? "The frame failed" : "No frame yet"}</Empty>}
        {ref && (
          <figure className="absolute bottom-2 left-2 w-14 overflow-hidden rounded-sm ring-1 ring-white/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ref} alt="The original shot" className="aspect-[9/16] w-full object-cover" />
            <figcaption className="bg-ink/85 text-center text-[10px] text-white">Original</figcaption>
          </figure>
        )}
        {s.frame_status === "approved" && <span className="absolute right-2 top-2 rounded-sm bg-ok px-1.5 py-0.5 text-xs font-semibold text-white">Approved</span>}
      </div>
    );
  }

  const clip = file(view === "draft" ? s.draft_path : s.final_path);
  const status = view === "draft" ? s.draft_status : s.final_status;
  const busy = making || status === "working";
  return (
    <div className={box}>
      {clip && !busy ? (
        <video src={clip} poster={frame} controls loop muted playsInline preload="metadata" className="h-full w-full object-cover" />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {frame && <img src={frame} alt="" className="h-full w-full object-cover opacity-30" />}
          {busy ? <Empty pulse>Making the clip</Empty> : <Empty>{status === "failed" ? "The clip failed" : "No clip yet"}</Empty>}
        </>
      )}
    </div>
  );
}

function Empty({ children, pulse }: { children: React.ReactNode; pulse?: boolean }) {
  return <div className={`absolute inset-0 grid place-items-center px-3 text-center text-sm font-medium text-haze ${pulse ? "developing text-white" : ""}`}>{children}</div>;
}

/** Shot list step: the words each frame will be made from. */
function ShotFields({ scene: s, save, remove }: { scene: Scene; save: (patch: Partial<Scene>) => Promise<void>; remove: () => void }) {
  const text = (key: "shot" | "motion" | "on_screen_text") => ({
    defaultValue: s[key],
    onBlur: (e: React.FocusEvent<HTMLTextAreaElement | HTMLInputElement>) => {
      if (e.target.value !== s[key]) save({ [key]: e.target.value }).catch(() => {});
    },
  });
  return (
    <>
      {s.original && (
        <p className="text-xs text-graphite">
          <span className="font-semibold text-ink">In the original: </span>
          {s.original}
        </p>
      )}
      <div>
        <label className="label" htmlFor={`shot-${s.id}`}>
          Your version shows
        </label>
        <textarea id={`shot-${s.id}`} rows={5} className="field" placeholder="What is in the picture" {...text("shot")} />
      </div>
      <div>
        <label className="label" htmlFor={`motion-${s.id}`}>
          How it moves
        </label>
        <input id={`motion-${s.id}`} className="field" placeholder="Slow push-in" {...text("motion")} />
      </div>
      <div>
        <label className="label" htmlFor={`text-${s.id}`}>
          Text on screen
        </label>
        <input id={`text-${s.id}`} className="field" placeholder="None" {...text("on_screen_text")} />
      </div>
      <div className="flex items-end gap-2">
        <div className="w-20">
          <label className="label" htmlFor={`dur-${s.id}`}>
            Seconds
          </label>
          <input
            id={`dur-${s.id}`}
            type="number"
            min={1}
            max={30}
            step={0.5}
            className="field"
            defaultValue={s.duration}
            onBlur={(e) => {
              const n = Number(e.target.value);
              if (n && n !== s.duration) save({ duration: n }).catch(() => {});
            }}
          />
        </div>
        <button onClick={remove} className="ml-auto pb-1.5 text-xs font-medium text-graphite underline hover:text-redo">
          Remove shot
        </button>
      </div>
    </>
  );
}

/** Frames step: approve, or say what to change. */
function FrameControls({
  scene: s,
  cost,
  making,
  approve,
  redo,
}: {
  scene: Scene;
  cost: number;
  making: boolean;
  approve: (on: boolean) => Promise<void>;
  redo: (note?: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const approved = s.frame_status === "approved";
  const price = cost ? money(cost) : "free";
  return (
    <>
      <button
        className={`btn w-full ${approved ? "border border-ok bg-ok/10 text-ok" : "btn-plain"}`}
        disabled={!s.frame_path || making}
        onClick={() => approve(!approved).catch(() => {})}
      >
        {approved ? "Approved. Undo" : "Approve this frame"}
      </button>
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          redo(note.trim() || undefined).then(() => setNote(""));
        }}
      >
        <label className="label" htmlFor={`note-${s.id}`}>
          What to change
        </label>
        <textarea id={`note-${s.id}`} rows={2} className="field" placeholder="Dress down to the ground" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn btn-plain w-full" disabled={making}>
          {s.frame_path ? (note.trim() ? `Change the frame, ${price}` : `Try a new frame, ${price}`) : `Make the frame, ${price}`}
        </button>
      </form>
      <p className="line-clamp-3 text-xs text-graphite">{s.shot}</p>
      {s.error && <p className="text-xs text-redo">{s.error}</p>}
    </>
  );
}

/** Draft and final steps: redo one clip without touching the others. */
function ClipControls({ scene: s, stage, cost, making, redo }: { scene: Scene; stage: "draft" | "final"; cost: number; making: boolean; redo: () => Promise<void> }) {
  const status = stage === "draft" ? s.draft_status : s.final_status;
  const has = stage === "draft" ? s.draft_path : s.final_path;
  return (
    <>
      <button className="btn btn-plain w-full" disabled={making || status === "working"} onClick={() => redo().catch(() => {})}>
        {has ? "Redo this clip" : "Make this clip"}, {cost ? money(cost) : "free"}
      </button>
      <p className="line-clamp-2 text-xs text-graphite">{s.motion || "No movement written for this shot."}</p>
      {s.error && <p className="text-xs text-redo">{s.error}</p>}
    </>
  );
}
