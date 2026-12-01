"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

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
      const form = new FormData(e.currentTarget);
      form.set("mode", mode);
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
      <p className="mt-1 text-sm text-graphite">Nothing is paid for on this page. You see each cost before it is spent.</p>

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
            <input name="source_url" type="url" placeholder="or paste a direct link to a video file" className="field mt-2" />
            <p className="mt-1 text-xs text-graphite">
              Upload works for any ad you have saved. A link only works if it points at the video file itself, not a web page.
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
          <p className="mt-1 text-xs text-graphite">The details an AI tends to get wrong. They go into every frame.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="products">
              Product photos, up to 3
            </label>
            <input id="products" name="products" type="file" accept="image/*" multiple className="field" />
          </div>
          <div>
            <label className="label" htmlFor="logo">
              Logo
            </label>
            <input id="logo" name="logo" type="file" accept="image/png,image/webp,image/jpeg" className="field" />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="changes">
            What should be different from the original
          </label>
          <textarea id="changes" name="changes" rows={2} className="field" placeholder="Shoot it in daylight. End on our 10% launch offer." />
        </div>
      </div>

      {error && <p className="mt-5 text-sm text-redo">{error}</p>}
      <button className="btn btn-go mt-6" disabled={busy}>
        {busy ? "Uploading" : mode === "copy" ? "Break the video into shots" : "Write the storyboard"}
      </button>
    </form>
  );
}
