"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MEDIA_BUCKET, browserClient } from "@/lib/supabase-browser";
import Link from "next/link";
import type { Brand, Connections } from "@/lib/types";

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
    else if (key === "reference") out.set("reference_path", await send(value, "reference"));
    else if (key === "products" && products < 3) out.append("product_path", await send(value, `product-${++products}`));
  }
  return out;
}

export default function NewVideo() {
  const router = useRouter();
  const [mode, setMode] = useState<"copy" | "idea" | "image">("copy");
  const [versions, setVersions] = useState(2);
  const [imageRate, setImageRate] = useState<number | null>(null);
  const [brand, setBrand] = useState<(Brand & { logo: string | null }) | null | undefined>(undefined);

  // The Brand profile is used for every video and image; show which one.
  useEffect(() => {
    api<{ brand: (Brand & { logo: string | null }) | null }>("/api/brand").then(
      (r) => setBrand(r.brand),
      () => setBrand(null),
    );
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // The price of one image with the model a new image post starts on.
  useEffect(() => {
    api<Connections>("/api/connections").then(
      (c) => setImageRate(c.gemini ? 0.0504 : c.openai ? 0.041 : 0),
      () => {},
    );
  }, []);
  const imagesCost = imageRate === null ? "" : imageRate ? `, about $${(imageRate * versions).toFixed(2)}` : ", free";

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

  const option = (value: "copy" | "idea" | "image", title: string, blurb: string) => (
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
      <h1 className="text-2xl font-bold tracking-tight">Create</h1>
      <p className="mt-1 text-sm text-graphite">
        Two things are enough: {mode === "copy" ? "the video to copy" : mode === "image" ? "what the image shows, or an ad image to copy," : "your idea"} and a
        photo of your product. The rest is worked out for you, and you can correct it on the next screen.
      </p>

      {brand !== undefined &&
        (brand?.name ? (
          <div className="mt-5 flex items-center gap-3 rounded-md border border-line bg-sheet px-3 py-2.5">
            {brand.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logo} alt="" className="h-8 max-w-24 object-contain" />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">Made for {brand.name}</p>
              <p className="text-xs text-graphite">Its logo, colours and tone are used automatically.</p>
            </div>
            <div className="flex gap-1">
              {brand.colors.slice(0, 4).map((c) => (
                <span key={c} className="h-4 w-4 rounded-full ring-1 ring-line" style={{ background: c }} title={c} />
              ))}
            </div>
            <Link href="/brand" className="text-xs font-medium text-brand underline">
              Change
            </Link>
          </div>
        ) : (
          <p className="mt-5 rounded-md bg-film/20 px-3 py-2 text-sm">
            Tip: add your website on{" "}
            <Link href="/brand" className="font-medium underline">
              Brand
            </Link>{" "}
            first, so every video and image uses your logo, colours and tone.
          </p>
        ))}

      <div className="mt-6 flex gap-3">
        {option("copy", "Copy a video", "Recreate an ad you like, shot for shot, with your product in it.")}
        {option("idea", "Video from an idea", "Describe the video and get a storyboard to edit.")}
        {option("image", "Image post", "A single ad image, made from a description or copied from an ad you like.")}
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
        ) : mode === "image" ? (
          <>
            <div>
              <label className="label" htmlFor="idea">
                What the image shows
              </label>
              <textarea
                id="idea"
                name="idea"
                rows={3}
                className="field"
                placeholder="The kaftan laid flat on a linen bed, morning light through the window, a coffee cup beside it."
              />
            </div>
            <div>
              <label className="label" htmlFor="reference">
                An ad image to copy, optional
              </label>
              <input id="reference" name="reference" type="file" accept="image/*" className="field" />
              <p className="mt-1 text-xs text-graphite">Its layout and style are copied; its product, brand and text are not.</p>
            </div>
            <div>
              <label className="label" htmlFor="image_text">
                Text on the image, optional
              </label>
              <input id="image_text" name="image_text" className="field" placeholder="20% off this week only" />
              <p className="mt-1 text-xs text-graphite">Keep it short. Check the spelling on each version before you use it.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label" htmlFor="aspect">
                  Shape
                </label>
                <select id="aspect" name="aspect" className="field" defaultValue="4:5">
                  <option value="4:5">Feed post, 4:5</option>
                  <option value="1:1">Square, 1:1</option>
                  <option value="9:16">Story or reel cover, 9:16</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="versions">
                  Versions to compare
                </label>
                <select id="versions" name="versions" className="field" value={versions} onChange={(e) => setVersions(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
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

        {mode !== "image" && (
          <div>
            <label className="label" htmlFor="changes">
              Anything to change from the original? Optional
            </label>
            <input id="changes" name="changes" className="field" placeholder="Shoot it in daylight. End on our 10% launch offer." />
          </div>
        )}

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
        {busy
          ? "Uploading"
          : mode === "copy"
            ? "Break the video into shots, about $0.03"
            : mode === "image"
              ? `Make ${versions} ${versions === 1 ? "image" : "images"}${imagesCost}`
              : "Write the storyboard, about $0.03"}
      </button>
    </form>
  );
}
