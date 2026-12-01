"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { MEDIA_BUCKET, browserClient } from "@/lib/supabase-browser";
import type { Connections } from "@/lib/types";

/**
 * With Supabase connected, send the files from the browser straight to storage and
 * hand the server their paths. Hosts like Vercel refuse request bodies over a few
 * megabytes, so a video cannot travel through the app's own server there.
 * On local files this does nothing and the files go to the server as before.
 */
async function uploadDirect(form: FormData): Promise<FormData> {
  const supabase = browserClient();
  const conn = await api<Connections>("/api/connections");
  if (!supabase || conn.storage !== "supabase" || !conn.userId) return form;

  const id = crypto.randomUUID();
  const out = new FormData();
  out.set("id", id);
  const send = async (file: File, name: string) => {
    const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const path = `${conn.userId}/${id}/${name}.${ext}`;
    const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: true });
    if (error) throw new Error(`Could not upload ${file.name}: ${error.message}`);
    return path;
  };

  let products = 0;
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") out.append(key, value);
    else if (value.size === 0) continue;
    else if (key === "source") out.set("source_path", await send(value, "source"));
    else if (key === "logo") out.set("logo_path", await send(value, "logo"));
    else if (key === "products" && products < 3) out.append("product_path", await send(value, `product-${++products}`));
  }
  return out;
}

export default function NewVideo() {
  const router = useRouter();
  const [mode, setMode] = useState<"copy" | "idea">("copy");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let form = new FormData(e.currentTarget);
      form.set("mode", mode);
      form = await uploadDirect(form);
      const { id } = await api<{ id: string }>("/api/projects", { form });
      router.push(`/v/${id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const option = (value: "copy" | "idea", title: string, blurb: string) => (
    <button
      type="button"
      onClick={() => setMode(value)}
      aria-pressed={mode === value}
      className={`flex-1 rounded-md border p-4 text-left ${mode === value ? "border-ink bg-sheet shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line bg-sheet/60 hover:border-ink/50"}`}
    >
      <span className="block text-sm font-semibold">{title}</span>
      <span className="mt-1 block text-xs text-graphite">{blurb}</span>
    </button>
  );

  return (
    <form onSubmit={create} className="mx-auto w-full max-w-2xl px-5 py-8">
      <h1 className="text-2xl font-bold tracking-tight">New video</h1>
      <p className="mt-1 text-sm text-graphite">
        Two things are enough: {mode === "copy" ? "the video to copy" : "your idea"} and a photo of your product. The rest is worked out for you, and you can
        correct it on the next screen.
      </p>

      <div className="mt-6 flex gap-3">
        {option("copy", "Copy a video", "Recreate an ad you like, shot for shot, with your product in it.")}
        {option("idea", "Start from an idea", "Describe the video and get a storyboard to edit.")}
      </div>

      <div className="mt-6 space-y-5">
        {mode === "copy" ? (
          <div>
            <label className="label" htmlFor="source">
              The video to copy
            </label>
            <input id="source" name="source" type="file" accept="video/*" className="field" />
            <input name="source_url" type="url" placeholder="or a link straight to the video file, ending in .mp4" className="field mt-2" />
            <p className="mt-1 text-xs text-graphite">
              A link to a Facebook, Instagram or TikTok page does not work yet. Save the video from there and upload it.
            </p>
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="idea">
              The idea
            </label>
            <textarea id="idea" name="idea" rows={3} className="field" placeholder="A morning at the bungalow: coffee on the deck, the jungle waking up, then the pool." />
          </div>
        )}

        <div>
          <label className="label" htmlFor="products">
            Photos of your product, up to 3
          </label>
          <input id="products" name="products" type="file" accept="image/*" multiple className="field" />
          <p className="mt-1 text-xs text-graphite">Clear, well-lit photos. Every frame is built from them, so they decide how true the product looks.</p>
        </div>

        <div>
          <label className="label" htmlFor="changes">
            Anything to change from the original? Optional
          </label>
          <input id="changes" name="changes" className="field" placeholder="Shoot it in daylight. End on our 10% launch offer." />
        </div>

        <details className="rounded-md border border-line bg-sheet/60 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold">Set the details yourself</summary>
          <p className="mt-2 text-xs text-graphite">Leave any of these blank and they are filled in from your photos and the video.</p>
          <div className="mt-3 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="product_name">
                  Product or service
                </label>
                <input id="product_name" name="product_name" className="field" placeholder="Holly kaftan" />
              </div>
              <div>
                <label className="label" htmlFor="title">
                  Name for this video
                </label>
                <input id="title" name="title" className="field" placeholder="Holly, evening look" />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="product_notes">
                What must stay true about it
              </label>
              <input id="product_notes" name="product_notes" className="field" placeholder="Floor length, loose sleeves, mustard cotton" />
            </div>
            <div>
              <label className="label" htmlFor="logo">
                Logo, placed in the corner of the finished video
              </label>
              <input id="logo" name="logo" type="file" accept="image/png,image/webp,image/jpeg" className="field" />
            </div>
          </div>
        </details>
      </div>

      {error && <p className="mt-5 text-sm text-redo">{error}</p>}
      <button className="btn btn-go mt-6" disabled={busy}>
        {busy ? "Uploading" : mode === "copy" ? "Break the video into shots, about $0.03" : "Write the storyboard, about $0.03"}
      </button>
    </form>
  );
}
