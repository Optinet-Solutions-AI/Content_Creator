"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, inBatches } from "@/lib/api";
import { IMAGE_MODELS, imageModel, money } from "@/lib/models";
import type { Connections, ProjectState, Scene } from "@/lib/types";
import SwipeReview from "./SwipeReview";

const file = (path: string | null) => (path ? `/api/files/${path}` : undefined);
const SHAPE: Record<string, { label: string; cls: string }> = {
  "4:5": { label: "Feed post, 4:5", cls: "aspect-[4/5]" },
  "1:1": { label: "Square, 1:1", cls: "aspect-square" },
  "9:16": { label: "Story or reel cover, 9:16", cls: "aspect-[9/16]" },
};

/** The screen for an image post: versions side by side, change one with a note, pick the one to use. */
export default function ImageStudio({ initial, conn }: { initial: ProjectState; conn: Connections }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const kept = useRef<Set<string>>(new Set());
  const started = useRef(false);
  const offered = useRef(false);
  const { project: p, scenes, jobs } = state;
  const model = imageModel(p.frame_model);
  const shape = SHAPE[p.aspect ?? "4:5"] ?? SHAPE["4:5"];
  const spent = jobs.reduce((n, j) => n + Number(j.cost), 0);

  const mark = (id: string, on: boolean) =>
    setPending((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const make = useCallback(async (list: Scene[], note?: string) => {
    await inBatches(list, 2, async (s) => {
      mark(s.id, true);
      try {
        setState(await api<ProjectState>(`/api/scenes/${s.id}/frame`, { json: { note } }));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        mark(s.id, false);
      }
    });
  }, []);

  // A new image post arrives with its versions waiting; make them straight away (the cost was shown on the form).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const waiting = initial.scenes.filter((s) => s.frame_status === "none");
    if (waiting.length) Promise.resolve().then(() => make(waiting));
  }, [initial.scenes, make]);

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

  const ready = scenes.filter((s) => s.frame_path && s.frame_status !== "working" && !pending.has(s.id));
  const stillMaking = scenes.some((s) => pending.has(s.id) || s.frame_status === "working");

  // Once the first versions are all made and none is picked yet, open the one-by-one review by itself.
  useEffect(() => {
    if (offered.current || stillMaking || p.final_path || ready.length < 2) return;
    offered.current = true;
    Promise.resolve().then(() => setReviewing(true));
  }, [stillMaking, p.final_path, ready.length]);

  const pick = (sceneId: string) => run("Picking", async () => setState(await api<ProjectState>(`/api/projects/${p.id}/choose`, { json: { scene_id: sceneId } })));

  const modelOk = (via: string) => (via === "gemini" ? conn.gemini : via === "openai" ? conn.openai : true);
  const price = model.rate ? money(model.rate) : "free";

  return (
    <div className="flex flex-1 flex-col">
      {reviewing && (
        <SwipeReview
          items={ready.map((s) => ({ id: s.id, src: file(s.frame_path)!, title: `Version ${s.idx + 1}`, shape: shape.cls }))}
          keepLabel="Keep"
          dropLabel="Discard"
          dropHint={`Discard removes it for good. Type a change first and it is redone with that change instead, about ${price}.`}
          onKeep={(sid) => {
            kept.current.add(sid);
          }}
          onDrop={(sid, note) => {
            const sc = scenes.find((x) => x.id === sid);
            if (note && sc) return make([sc], note);
            return run("Removing", async () => setState(await api<ProjectState>(`/api/scenes/${sid}`, { method: "DELETE" })));
          }}
          onClose={() => {
            setReviewing(false);
            // Keeping exactly one means that is the image.
            const only = [...kept.current];
            if (only.length === 1 && !p.final_path) pick(only[0]);
            kept.current = new Set();
          }}
          done={(k) => (k === 1 ? "Kept 1. Close to make it your image." : k ? `Kept ${k}. Close, then click Use this one on your favourite.` : "Nothing kept. Make another version from the panel.")}
        />
      )}
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2 border-b border-line bg-sheet px-5 py-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight">{p.title}</h1>
          <p className="text-xs text-graphite">
            Image post, {shape.label.toLowerCase()}, {scenes.length} {scenes.length === 1 ? "version" : "versions"}, {spent ? `${money(spent)} spent` : "nothing spent yet"}
          </p>
        </div>
        <button
          className="ml-auto text-xs font-medium text-graphite underline hover:text-redo"
          onClick={() => {
            if (!window.confirm(`Delete "${p.title}" and every version made for it?`)) return;
            run("Deleting", async () => {
              await api(`/api/projects/${p.id}`, { method: "DELETE" });
              router.push("/library");
            });
          }}
        >
          Delete image post
        </button>
      </div>

      {error && (
        <p role="alert" className="border-b border-redo/30 bg-redo/10 px-5 py-2 text-sm text-redo">
          {error}
        </p>
      )}

      <div className="flex flex-1 flex-col lg:flex-row">
        <section className="min-w-0 flex-1 p-5">
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {scenes.map((s) => (
              <Version
                key={s.id}
                scene={s}
                shapeCls={shape.cls}
                picked={Boolean(s.frame_path) && s.frame_path === p.final_path}
                making={pending.has(s.id) || s.frame_status === "working"}
                price={price}
                onPick={() => pick(s.id)}
                onRedo={(note) => make([s], note)}
                onRemove={() => run("Removing", async () => setState(await api<ProjectState>(`/api/scenes/${s.id}`, { method: "DELETE" })))}
              />
            ))}
          </ul>
        </section>

        <aside className="w-full shrink-0 space-y-6 border-t border-line bg-sheet p-5 lg:w-80 lg:border-l lg:border-t-0">
          <div className="space-y-2.5">
            <h2 className="text-base font-bold">{p.final_path ? "Your image" : "Pick the one to use"}</h2>
            {p.final_path ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={file(p.final_path)} alt="The picked version" className={`${shape.cls} w-full rounded-md object-cover ring-1 ring-line`} />
                <a className="btn btn-go w-full" href={`${file(p.final_path)}?download`}>
                  Download the image
                </a>
                <a className="btn btn-plain w-full" href={`/calendar?video=${p.id}`}>
                  Schedule a post
                </a>
                <TextTool
                  busy={Boolean(busy)}
                  onAdd={(t) =>
                    run("Adding text", async () => {
                      const picked = scenes.find((s) => s.frame_path === p.final_path);
                      setState(await api<ProjectState>(`/api/projects/${p.id}/text`, { json: { ...t, scene_id: picked?.id } }));
                    })
                  }
                />
              </>
            ) : (
              <p className="text-sm text-graphite">Compare the versions, fix any with a note, then click Use this one. A version costs about {price}.</p>
            )}
          </div>

          {ready.length > 0 && (
            <button className="btn btn-plain w-full" onClick={() => setReviewing(true)}>
              Review one by one
            </button>
          )}

          <div className="space-y-2.5">
            <h2 className="text-sm font-bold">The brief</h2>
            <p className="text-sm text-graphite">{scenes[0]?.shot || p.idea || "Copy the reference ad with our product."}</p>
            {scenes[0]?.on_screen_text && (
              <p className="text-sm">
                <span className="font-medium">Text on the image:</span> {scenes[0].on_screen_text}
              </p>
            )}
            {scenes[0]?.ref_path && (
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={file(scenes[0].ref_path)} alt="The ad being copied" className="max-h-40 rounded-md ring-1 ring-line" />
                <figcaption className="mt-1 text-xs text-graphite">The ad being copied</figcaption>
              </figure>
            )}
          </div>

          <div className="space-y-2.5">
            <label className="label" htmlFor="img-model">
              Images made by
            </label>
            <select
              id="img-model"
              className="field"
              value={p.frame_model}
              onChange={(e) => run("Saving", async () => setState(await api<ProjectState>(`/api/projects/${p.id}`, { method: "PATCH", json: { frame_model: e.target.value } })))}
            >
              {IMAGE_MODELS.map((m) => (
                <option key={m.id} value={m.id} disabled={!modelOk(m.via)}>
                  {m.name}, {m.rate ? `$${m.rate.toFixed(3)} an image` : "free"}
                  {modelOk(m.via) ? "" : " (needs a key)"}
                </option>
              ))}
            </select>
            <button
              className="btn btn-plain w-full"
              disabled={Boolean(busy) || scenes.length >= 8}
              onClick={() =>
                run("Adding", async () => {
                  const next = await api<ProjectState>(`/api/projects/${p.id}/scenes`, { method: "POST" });
                  setState(next);
                  const added = next.scenes[next.scenes.length - 1];
                  await make([added]);
                })
              }
            >
              {busy === "Adding" ? "Making another version" : `Make another version, ${price}`}
            </button>
          </div>

          <p className="text-sm">
            <span className="font-bold">Spent on this image post:</span> {spent ? money(spent) : "$0"}
          </p>
        </aside>
      </div>
    </div>
  );
}

function Version({
  scene: s,
  shapeCls,
  picked,
  making,
  price,
  onPick,
  onRedo,
  onRemove,
}: {
  scene: Scene;
  shapeCls: string;
  picked: boolean;
  making: boolean;
  price: string;
  onPick: () => void;
  onRedo: (note?: string) => Promise<void>;
  onRemove: () => void;
}) {
  const [note, setNote] = useState("");
  const src = file(s.frame_path);
  return (
    <li className={`rounded-lg bg-sheet p-3 ring-1 ${picked ? "ring-2 ring-ok" : "ring-line"}`}>
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-graphite">
        <span>Version {s.idx + 1}</span>
        {picked && <span className="rounded-sm bg-ok px-1.5 py-0.5 font-semibold text-white">Picked</span>}
      </div>
      <div className={`relative ${shapeCls} w-full overflow-hidden rounded-md bg-[#0c141b]`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt={`Version ${s.idx + 1}`} className={`h-full w-full object-cover ${making ? "opacity-30" : ""}`} />}
        {making && <div className="developing absolute inset-0 grid place-items-center text-sm font-medium text-white">Making the image</div>}
        {!src && !making && (
          <div className="absolute inset-0 grid place-items-center px-3 text-center text-sm text-haze">{s.frame_status === "failed" ? "This version failed" : "Not made yet"}</div>
        )}
      </div>
      <div className="mt-3 space-y-2">
        <button className={`btn w-full ${picked ? "border border-ok bg-ok/10 text-ok" : "btn-go"}`} disabled={!src || making || picked} onClick={onPick}>
          {picked ? "This is the one" : "Use this one"}
        </button>
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            onRedo(note.trim() || undefined).then(() => setNote(""));
          }}
        >
          <label className="label" htmlFor={`note-${s.id}`}>
            What to change
          </label>
          <textarea id={`note-${s.id}`} rows={2} className="field" placeholder="Make the price bigger" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn btn-plain w-full" disabled={making}>
            {src ? (note.trim() ? `Change it, ${price}` : `Try a new one, ${price}`) : `Make it, ${price}`}
          </button>
        </form>
        {s.error && <p className="text-xs text-redo">{s.error}</p>}
        {!picked && (
          <button onClick={onRemove} className="text-xs font-medium text-graphite underline hover:text-redo">
            Remove version
          </button>
        )}
      </div>
    </li>
  );
}

/** Put text on the picked image, drawn exactly as typed. Free, and it makes a new version, so nothing is lost. */
function TextTool({ busy, onAdd }: { busy: boolean; onAdd: (t: { headline: string; sub: string; position: string; style: string }) => Promise<void> }) {
  const [headline, setHeadline] = useState("");
  const [sub, setSub] = useState("");
  const [position, setPosition] = useState("bottom");
  const [style, setStyle] = useState("light");
  const choice = (value: string, current: string, set: (v: string) => void, label: string) => (
    <button
      key={value}
      type="button"
      aria-pressed={current === value}
      onClick={() => set(value)}
      className={`rounded-md border px-2 py-1 text-xs font-medium ${current === value ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite hover:border-ink/40"}`}
    >
      {label}
    </button>
  );
  return (
    <details className="rounded-md border border-line p-3">
      <summary className="cursor-pointer text-sm font-semibold">Add text, free</summary>
      <div className="mt-3 space-y-2.5">
        <div>
          <label className="label" htmlFor="tt-headline">
            Headline
          </label>
          <input id="tt-headline" className="field" value={headline} onChange={(e) => setHeadline(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="tt-sub">
            Smaller line <span className="font-normal text-graphite">optional</span>
          </label>
          <input id="tt-sub" className="field" value={sub} onChange={(e) => setSub(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-graphite">Where</span>
          {choice("top", position, setPosition, "Top")}
          {choice("center", position, setPosition, "Middle")}
          {choice("bottom", position, setPosition, "Bottom")}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-graphite">Style</span>
          {choice("light", style, setStyle, "White")}
          {choice("dark", style, setStyle, "Black")}
          {choice("brand", style, setStyle, "Brand colour")}
        </div>
        <button className="btn btn-go w-full" disabled={busy || (!headline.trim() && !sub.trim())} onClick={() => onAdd({ headline, sub, position, style })}>
          {busy ? "Working" : "Put it on the image"}
        </button>
        <p className="text-xs text-graphite">Spelled exactly as typed. Saved as a new version, so the original stays.</p>
      </div>
    </details>
  );
}
