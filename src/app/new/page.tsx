"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { MEDIA_BUCKET, browserClient } from "@/lib/supabase-browser";
import type { Brand, Connections } from "@/lib/types";

type BrandView = Brand & { logo: string | null };

/**
 * With Supabase connected, send files from the browser straight to storage and hand the server
 * their paths. Hosts like Vercel refuse request bodies over a few megabytes, so a video cannot
 * travel through the app's own server there. On local files the form is sent as it is.
 */
async function uploadDirect(form: FormData, conn: Connections | null): Promise<FormData> {
  const supabase = browserClient();
  if (!supabase || conn?.storage !== "supabase" || !conn.userId) return form;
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
    else if (key === "products" && products < 3) out.append("product_path", await send(value, `product-${++products}`));
  }
  return out;
}

/**
 * Create: pick what the post is about from what the brand sells, then make a video or an image.
 * Everything else (name, details, photos, logo, colours, tone) comes from the brand.
 */
export default function Create() {
  const router = useRouter();
  const [brand, setBrand] = useState<BrandView | null | undefined>(undefined);
  const [conn, setConn] = useState<Connections | null>(null);
  const [picked, setPicked] = useState<string>("");
  const [direction, setDirection] = useState("");
  const [busy, setBusy] = useState<"" | "video" | "image">("");
  const [error, setError] = useState("");
  const other = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    api<{ brand: BrandView | null }>("/api/brand").then(
      (r) => {
        setBrand(r.brand);
        setPicked(r.brand?.catalog?.[0]?.id ?? "other");
      },
      () => setBrand(null),
    );
    api<Connections>("/api/connections").then(setConn, () => {});
  }, []);

  const items = brand?.catalog ?? [];
  const rate = conn ? (conn.gemini ? 0.0504 : conn.openai ? 0.041 : 0) : null;
  const videoCost = rate === null ? "" : `About $${(0.03 + 6 * rate).toFixed(2)} for the storyboard and frames.`;
  const imageCost = rate === null ? "" : rate ? `About $${(2 * rate).toFixed(2)} for two versions.` : "Free placeholder versions.";

  async function make(kind: "video" | "image") {
    setBusy(kind);
    setError("");
    try {
      const form = new FormData();
      const field = (name: string) => (more.current?.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement | null) ?? null;
      const copy = (field("source") as HTMLInputElement | null)?.files?.[0];
      form.set("mode", kind === "image" ? "image" : copy ? "copy" : "idea");
      form.set(copy && kind === "video" ? "changes" : "idea", direction.trim());
      if (kind === "video" && copy) form.set("source", copy);
      if (kind === "image") {
        form.set("aspect", field("aspect")?.value ?? "4:5");
        form.set("versions", "2");
      }
      if (picked !== "other") form.set("item", picked);
      else {
        const name = (other.current?.querySelector('[name="product_name"]') as HTMLInputElement | null)?.value.trim() ?? "";
        const photos = (other.current?.querySelector('[name="products"]') as HTMLInputElement | null)?.files;
        if (!name && !direction.trim() && !copy) throw new Error("Say what it is about: name it, or describe the post.");
        form.set("product_name", name);
        for (const f of Array.from(photos ?? []).slice(0, 3)) form.append("products", f);
      }
      const { id } = await api<{ id: string }>("/api/projects", { form: await uploadDirect(form, conn) });
      router.push(kind === "video" ? `/v/${id}?auto=frames` : `/v/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }

  if (brand === undefined) return <p className="px-5 py-8 text-sm text-graphite">Opening</p>;

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Create</h1>
        {brand?.name && (
          <p className="ml-auto flex items-center gap-2 text-sm text-graphite">
            for <span className="font-semibold text-ink">{brand.name.split(/[—|-]/)[0].trim()}</span>
            <Link href="/brand" className="text-xs font-medium text-brand underline">
              Brand
            </Link>
          </p>
        )}
      </div>

      {!brand?.name && (
        <div className="mt-5 rounded-lg border border-line bg-sheet p-5">
          <p className="font-semibold">Start with your website.</p>
          <p className="mt-1 text-sm text-graphite">It gives the tool your products, photos, logo and colours, so there is nothing to fill in here.</p>
          <Link href="/brand" className="btn btn-go mt-4">
            Add my website
          </Link>
        </div>
      )}

      <h2 className="mt-7 text-sm font-semibold">What is it about?</h2>
      <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => setPicked(c.id)}
              aria-pressed={picked === c.id}
              className={`block w-full overflow-hidden rounded-lg bg-sheet text-left ring-2 ${picked === c.id ? "ring-brand" : "ring-transparent hover:ring-line"}`}
            >
              <div className="aspect-square bg-table">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.images[0] ? <img src={`/api/files/${c.images[0]}`} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center px-2 text-center text-xs text-graphite">No photo</div>}
              </div>
              <span className="block truncate px-2.5 py-2 text-sm font-medium">{c.name}</span>
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => setPicked("other")}
            aria-pressed={picked === "other"}
            className={`grid aspect-square w-full place-items-center rounded-lg border border-dashed bg-sheet/60 px-2 text-center text-sm font-medium ring-2 ${picked === "other" ? "border-transparent ring-brand" : "border-ink/25 ring-transparent hover:border-ink/50"}`}
          >
            Something else
          </button>
        </li>
      </ul>

      {picked === "other" && (
        <div ref={other} className="mt-3 grid gap-3 rounded-lg border border-line bg-sheet p-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="product_name">
              What is it?
            </label>
            <input id="product_name" name="product_name" className="field" />
          </div>
          <div>
            <label className="label" htmlFor="products">
              Photos of it, up to 3
            </label>
            <input id="products" name="products" type="file" accept="image/*" multiple className="field" />
          </div>
        </div>
      )}

      <label className="mt-6 block text-sm font-semibold" htmlFor="direction">
        Anything specific? <span className="font-normal text-graphite">Optional</span>
      </label>
      <input id="direction" className="field mt-2" value={direction} onChange={(e) => setDirection(e.target.value)} />
      <p className="mt-1 text-xs text-graphite">An offer, a mood, a setting. Leave it empty and the tool proposes the idea.</p>

      {error && <p className="mt-5 rounded-md border border-redo/30 bg-redo/10 px-3 py-2 text-sm text-redo">{error}</p>}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div>
          <button className="btn btn-go w-full py-3 text-base" disabled={Boolean(busy)} onClick={() => make("video")}>
            {busy === "video" ? "Starting" : "Make a video"}
          </button>
          <p className="mt-1.5 text-xs text-graphite">{videoCost} You approve the frames before any clip is made.</p>
        </div>
        <div>
          <button className="btn btn-plain w-full py-3 text-base" disabled={Boolean(busy)} onClick={() => make("image")}>
            {busy === "image" ? "Starting" : "Make an image"}
          </button>
          <p className="mt-1.5 text-xs text-graphite">{imageCost} Pick the one you like.</p>
        </div>
      </div>

      <details ref={more} className="mt-8 text-sm">
        <summary className="cursor-pointer font-medium text-graphite">More options</summary>
        <div className="mt-3 grid gap-4 rounded-lg border border-line bg-sheet p-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="source">
              Copy an ad video
            </label>
            <input id="source" name="source" type="file" accept="video/*" className="field" />
            <p className="mt-1 text-xs text-graphite">Upload an ad you like and Make a video recreates it shot for shot, with your product.</p>
          </div>
          <div>
            <label className="label" htmlFor="aspect">
              Image shape
            </label>
            <select id="aspect" name="aspect" className="field" defaultValue="4:5">
              <option value="4:5">Feed post, 4:5</option>
              <option value="1:1">Square, 1:1</option>
              <option value="9:16">Story, 9:16</option>
            </select>
          </div>
        </div>
      </details>
    </div>
  );
}
