"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import BrandLogo from "./BrandLogo";
import type { BrandItem } from "./Sidebar";
import { ANGLES } from "@/lib/angles";
import { imageModel } from "@/lib/models";
import { MEDIA_BUCKET, browserClient } from "@/lib/supabase-browser";
import type { Brand, Connections } from "@/lib/types";

type BrandView = Brand & { logo: string | null };

interface Recent {
  id: string;
  title: string;
  cover: string | null;
  video: string | null;
  kind: "video" | "image";
}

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

/** What is still missing from the brand, as the few steps that make everything else work. */
function setupSteps(b: BrandView | null): { label: string; done: boolean }[] {
  return [
    { label: "Read your website", done: Boolean(b?.website && b.name) },
    { label: "Check what you sell", done: Boolean(b?.catalog?.length) },
    { label: "Logo and colours", done: Boolean(b?.logo && b.colors?.length) },
  ];
}

/**
 * Home: make something. Pick what it is about from what the brand sells, pick an angle or describe it,
 * then make a video or an image. Name, details, photos, logo, colours and tone all come from the brand.
 */
export default function CreateHome() {
  const router = useRouter();
  const [brand, setBrand] = useState<BrandView | null | undefined>(undefined);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [brandId, setBrandId] = useState("");
  const [conn, setConn] = useState<Connections | null>(null);
  const [recent, setRecent] = useState<Recent[] | null>(null);
  const [picked, setPicked] = useState<string>("");
  const [angle, setAngle] = useState("");
  const [direction, setDirection] = useState("");
  const [busy, setBusy] = useState<"" | "video" | "image">("");
  const [error, setError] = useState("");
  const other = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    api<{ current: string | null; brands: BrandItem[] }>("/api/brands").then(
      (r) => {
        setBrands(r.brands);
        if (r.current) pickBrand(r.current);
        else setBrand(null);
      },
      () => setBrand(null),
    );
    api<Connections>("/api/connections").then(setConn, () => {});
    api<Recent[]>("/api/projects").then((rows) => setRecent(rows.slice(0, 6)), () => setRecent([]));
  }, []);

  const items = brand?.catalog ?? [];
  const steps = setupSteps(brand ?? null);
  const stepsDone = steps.filter((s) => s.done).length;
  const rate = conn ? imageModel(conn.gemini ? "nano-banana" : conn.openai ? "gpt-image" : "placeholder", conn.models.image).rate : null;
  const videoCost = rate === null ? "" : `About $${(0.03 + 6 * rate).toFixed(2)} for the storyboard and frames.`;
  const imageCost = rate === null ? "" : rate ? `About $${(2 * rate).toFixed(2)} for two versions.` : "Free placeholder versions.";
  const chosen = ANGLES.find((a) => a.id === angle);

  /** Load the brand that this piece is for: its products, photos, look and voice. */
  function pickBrand(id: string) {
    setBrandId(id);
    api<{ brand: BrandView | null }>(`/api/brand?brand=${id}`).then(
      (r) => {
        setBrand(r.brand);
        setPicked(r.brand?.catalog?.[0]?.id ?? "other");
      },
      () => setBrand(null),
    );
  }

  async function make(kind: "video" | "image") {
    setBusy(kind);
    setError("");
    try {
      const form = new FormData();
      const field = (name: string) => (more.current?.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement | null) ?? null;
      const copy = (field("source") as HTMLInputElement | null)?.files?.[0];
      const brief = [chosen?.brief, direction.trim()].filter(Boolean).join(" ");
      form.set("mode", kind === "image" ? "image" : copy ? "copy" : "idea");
      form.set(copy && kind === "video" ? "changes" : "idea", brief);
      if (kind === "video" && copy) form.set("source", copy);
      if (kind === "image") {
        form.set("aspect", field("aspect")?.value ?? "4:5");
        form.set("versions", "2");
      }
      if (picked !== "other") form.set("item", picked);
      else {
        const name = (other.current?.querySelector('[name="product_name"]') as HTMLInputElement | null)?.value.trim() ?? "";
        const photos = (other.current?.querySelector('[name="products"]') as HTMLInputElement | null)?.files;
        if (!name && !brief && !copy) throw new Error("Say what it is about: name it, pick an angle, or describe the post.");
        form.set("product_name", name);
        for (const f of Array.from(photos ?? []).slice(0, 3)) form.append("products", f);
      }
      if (!brandId) throw new Error("Pick the brand it is for.");
      const { id } = await api<{ id: string }>(`/api/projects?brand=${brandId}`, { form: await uploadDirect(form, conn) });
      router.push(kind === "video" ? `/v/${id}?auto=frames` : `/v/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }

  if (brand === undefined) return <p className="px-5 py-8 text-sm text-graphite">Opening</p>;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8">
      <p className="text-sm text-graphite">Dashboard</p>
      <h1 className="text-3xl font-bold tracking-tight">What are we making today?</h1>

      <section className="mt-7">
        <h2 className="text-sm font-semibold">1. Which brand?</h2>
        {brands.length ? (
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Brand">
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={brandId === b.id}
                onClick={() => pickBrand(b.id)}
                className={`flex items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm font-medium transition ${brandId === b.id ? "border-brand bg-brand/5" : "border-line bg-sheet hover:border-ink/40"}`}
              >
                <BrandLogo src={b.logo} name={b.name || b.website} size={26} />
                <span className="max-w-[14rem] truncate">{(b.name || b.website).split(/[—|]/)[0].trim()}</span>
              </button>
            ))}
            <Link href="/brands?add=1" className="rounded-full border border-dashed border-ink/25 px-3.5 py-1.5 text-sm text-graphite hover:border-ink/50 hover:text-ink">
              + Add a brand
            </Link>
          </div>
        ) : (
          <p className="mt-2 text-sm text-graphite">
            No brands yet.{" "}
            <Link href="/brands?add=1" className="font-medium text-ink underline">
              Add one
            </Link>{" "}
            to make content for it.
          </p>
        )}
        {brand && stepsDone < steps.length && (
          <p className="mt-2 text-xs text-graphite">
            This brand is {stepsDone} of {steps.length} set up.{" "}
            <Link href={`/brands/${brandId}`} className="font-medium text-ink underline">
              Finish it
            </Link>{" "}
            for better results.
          </p>
        )}
      </section>

      <section className="mt-7">
        <h2 className="text-sm font-semibold">2. What is it about?</h2>
        <ul className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {items.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setPicked(c.id)}
                aria-pressed={picked === c.id}
                className={`block w-full overflow-hidden rounded-lg bg-sheet text-left ring-2 transition ${picked === c.id ? "ring-brand" : "ring-transparent hover:ring-line"}`}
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
          <div ref={other} className="mt-3 grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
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
      </section>

      <section className="mt-7">
        <h2 className="text-sm font-semibold">
          3. The angle <span className="font-normal text-graphite">optional</span>
        </h2>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Angle">
          {ANGLES.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={angle === a.id}
              title={a.hint}
              onClick={() => setAngle(angle === a.id ? "" : a.id)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${angle === a.id ? "border-brand bg-brand text-white" : "border-line bg-sheet text-ink hover:border-ink/40"}`}
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-xl border border-line bg-sheet p-1.5 focus-within:border-brand">
          <textarea
            aria-label="Describe it"
            rows={2}
            className="block w-full resize-none bg-transparent px-2.5 py-2 text-base outline-none"
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
          />
        </div>
        <p className="mt-1 text-xs text-graphite">
          {chosen ? `${chosen.hint}. Add any details, such as the offer or the season.` : "Describe it in your words, or leave it empty and the AI proposes the idea."}
        </p>
      </section>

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

      <details ref={more} className="mt-6 text-sm">
        <summary className="cursor-pointer font-medium text-graphite">More options</summary>
        <div className="mt-3 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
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

      {recent && recent.length > 0 && (
        <section className="mt-10">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Recent</h2>
            <Link href="/assets" className="text-sm font-medium text-brand hover:underline">
              See all
            </Link>
          </div>
          <ul className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {recent.map((r) => (
              <li key={r.id}>
                <Link href={`/v/${r.id}`} className="group block">
                  <div className="aspect-[9/16] overflow-hidden rounded-md bg-ink">
                    {r.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.cover} alt="" className={`h-full w-full group-hover:opacity-85 ${r.kind === "image" ? "bg-[#e4e8ee] object-contain" : "object-cover"}`} />
                    ) : (
                      <div className="grid h-full place-items-center text-xs text-haze">No frames yet</div>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs font-medium">{r.title}</p>
                  <p className="text-[11px] text-graphite">{r.video ? "Finished" : "In progress"}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
