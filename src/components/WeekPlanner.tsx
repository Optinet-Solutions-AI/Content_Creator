"use client";

import { useEffect, useState } from "react";
import { api, inBatches } from "@/lib/api";
import { ANGLES } from "@/lib/angles";
import { imageModel } from "@/lib/models";
import { addDays, at, dayLabel, ymd } from "@/lib/dates";
import { PLATFORM_NAME, PLATFORMS, type Brand, type Connections, type Platform, type ProjectState } from "@/lib/types";

type BrandView = Brand & { logo: string | null };

/** Angles used when planning by itself. Offer and Announcement are left out so it never invents a deal or a launch. */
const ROTATION = ANGLES.filter((a) => !["offer", "new"].includes(a.id));

/** Spread n posts over the days left in the week, from tomorrow at the earliest. */
function slots(weekStart: Date, n: number, time: string): string[] {
  const tomorrow = addDays(new Date(new Date().setHours(0, 0, 0, 0)), 1);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter((d) => d >= tomorrow);
  if (!days.length || !n) return [];
  return Array.from({ length: n }, (_, i) => at(ymd(days[Math.floor((i * days.length) / n)]), time));
}

/**
 * Plan a week, Holo-style: say how many images and videos, and each one is made from the brand's products
 * with a rotating angle, given a caption, and put on the calendar to approve. Videos stop at the frames,
 * so no clip is paid for until someone approves them.
 */
export default function WeekPlanner({ weekStart, onClose, onDone }: { weekStart: Date; onClose: () => void; onDone: () => void }) {
  const [brand, setBrand] = useState<BrandView | null>(null);
  const [conn, setConn] = useState<Connections | null>(null);
  const [images, setImages] = useState(3);
  const [videos, setVideos] = useState(1);
  const [aspect, setAspect] = useState("4:5");
  const [time, setTime] = useState("10:00");
  const [theme, setTheme] = useState("");
  const [platforms, setPlatforms] = useState<Platform[]>(["instagram", "facebook"]);
  const [items, setItems] = useState<string[]>([]);
  const [progress, setProgress] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    api<{ brand: BrandView | null }>("/api/brand").then(
      (r) => {
        setBrand(r.brand);
        setItems((r.brand?.catalog ?? []).map((c) => c.id));
      },
      () => {},
    );
    api<Connections>("/api/connections").then(setConn, () => {});
  }, []);

  const catalog = brand?.catalog ?? [];
  const total = images + videos;
  const when = slots(weekStart, total, time);
  const rate = conn ? imageModel(conn.gemini ? "nano-banana" : conn.openai ? "gpt-image" : "placeholder", conn.models.image).rate : 0;
  const cost = images * (rate + 0.002) + videos * (0.03 + 6 * rate + 0.002);
  const running = Boolean(progress) && !finished;

  async function plan() {
    const chosen = catalog.filter((c) => items.includes(c.id));
    // Spread the videos evenly among the images.
    const kinds: ("image" | "video")[] = Array.from({ length: total }, () => "image");
    for (let j = 0; j < videos; j++) kinds[Math.min(total - 1, Math.floor(((j + 0.5) * total) / videos))] = "video";
    setLog([]);
    for (let i = 0; i < total; i++) {
      const kind = kinds[i];
      const item = chosen.length ? chosen[i % chosen.length] : null;
      const angle = ROTATION[i % ROTATION.length];
      const name = `${kind === "image" ? "Image" : "Video"} ${i + 1} of ${total}${item ? `, ${item.name}` : ""}, ${angle.label.toLowerCase()}`;
      try {
        setProgress(`Making ${name}`);
        const form = new FormData();
        form.set("mode", kind === "image" ? "image" : "idea");
        form.set("idea", [theme.trim() && `This week's theme: ${theme.trim()}.`, angle.brief].filter(Boolean).join(" "));
        if (item) form.set("item", item.id);
        if (kind === "image") {
          form.set("aspect", aspect);
          form.set("versions", "1");
        }
        const { id } = await api<{ id: string }>("/api/projects", { form });
        if (kind === "image") {
          const st = await api<ProjectState>(`/api/projects/${id}`);
          const scene = st.scenes[0];
          if (scene) {
            await api<ProjectState>(`/api/scenes/${scene.id}/frame`, { json: {} });
            await api<ProjectState>(`/api/projects/${id}/choose`, { json: { scene_id: scene.id } });
          }
        } else {
          let st = await api<ProjectState>(`/api/projects/${id}/analyze`, { method: "POST" });
          st = await api<ProjectState>(`/api/projects/${id}`, { method: "PATCH", json: { stage: "frames" } });
          setProgress(`Making the frames for ${name}`);
          await inBatches(st.scenes, 3, async (sc) => {
            await api<ProjectState>(`/api/scenes/${sc.id}/frame`, { json: {} });
          });
        }
        setProgress(`Writing the caption for ${name}`);
        const { caption } = await api<{ caption: string }>("/api/posts/caption", { json: { project_id: id, campaign_id: null, platforms, note: theme } });
        await api("/api/posts", { json: { project_id: id, caption, platforms, scheduled_at: when[i], status: "draft" } });
        setLog((l) => [...l, `✓ ${name}, ${dayLabel(ymd(new Date(when[i])))}${kind === "video" ? ": frames ready to approve" : ""}`]);
      } catch (e) {
        setLog((l) => [...l, `✗ ${name}: ${(e as Error).message}`]);
      }
    }
    setProgress("Done");
    setFinished(true);
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="plan-title" onClick={running ? undefined : onClose}>
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg bg-sheet shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 id="plan-title" className="text-base font-semibold">
            Plan the week of {weekStart.toLocaleDateString(undefined, { day: "numeric", month: "long" })}
          </h2>
          {!running && (
            <button onClick={onClose} className="text-sm font-medium text-graphite hover:text-ink">
              Close
            </button>
          )}
        </div>

        {progress ? (
          <div className="space-y-3 p-5">
            <p className={`text-sm font-semibold ${running ? "developing" : ""}`}>{finished ? "The week is planned. Every post is waiting for your approval." : progress}</p>
            {running && <p className="text-xs text-graphite">Keep this window open. Each image takes about half a minute, each video a couple of minutes.</p>}
            <ul className="space-y-1 text-sm">
              {log.map((l) => (
                <li key={l} className={l.startsWith("✗") ? "text-redo" : "text-graphite"}>
                  {l}
                </li>
              ))}
            </ul>
            {finished && (
              <button className="btn btn-go" onClick={onClose}>
                Review the week
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-5 p-5">
            {!catalog.length && <p className="rounded-md bg-film/20 px-3 py-2 text-sm">Read your website on Brand first, so the week can be made from what you sell.</p>}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label" htmlFor="plan-images">
                  Images
                </label>
                <select id="plan-images" className="field" value={images} onChange={(e) => setImages(Number(e.target.value))}>
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="plan-videos">
                  Videos
                </label>
                <select id="plan-videos" className="field" value={videos} onChange={(e) => setVideos(Number(e.target.value))}>
                  {[0, 1, 2, 3].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="plan-time">
                  Posting time
                </label>
                <input id="plan-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="plan-aspect">
                Image shape
              </label>
              <select id="plan-aspect" className="field" value={aspect} onChange={(e) => setAspect(e.target.value)}>
                <option value="4:5">Feed post, 4:5</option>
                <option value="1:1">Square, 1:1</option>
                <option value="9:16">Story, 9:16</option>
              </select>
            </div>

            {catalog.length > 0 && (
              <fieldset>
                <legend className="label">About</legend>
                <div className="flex flex-wrap gap-2">
                  {catalog.map((c) => {
                    const on = items.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setItems(on ? items.filter((x) => x !== c.id) : [...items, c.id])}
                        className={`rounded-full border px-3 py-1 text-sm font-medium ${on ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite hover:border-ink/40"}`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-xs text-graphite">Posts take turns through these, each with a different angle.</p>
              </fieldset>
            )}

            <div>
              <label className="label" htmlFor="plan-theme">
                Theme this week <span className="font-normal text-graphite">optional</span>
              </label>
              <input id="plan-theme" className="field" value={theme} onChange={(e) => setTheme(e.target.value)} />
              <p className="mt-1 text-xs text-graphite">An offer, a season or an event, such as a holiday sale. Every post and caption will use it.</p>
            </div>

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

            <p className="text-sm text-graphite">
              {!total
                ? "Pick how many images and videos."
                : when.length < total
                ? "No days left in this week to post on. Pick next week instead."
                : `${total} posts from ${dayLabel(ymd(new Date(when[0])))} to ${dayLabel(ymd(new Date(when[when.length - 1])))}, about $${cost.toFixed(2)} in all. Videos stop at the frames: no clip is paid for until you approve them.`}
            </p>

            <button className="btn btn-go w-full py-3" disabled={!total || when.length < total || !platforms.length} onClick={plan}>
              Plan the week
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
