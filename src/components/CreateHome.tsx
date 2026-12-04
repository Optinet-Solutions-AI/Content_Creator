"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { ANGLES } from "@/lib/angles";
import { imageModel } from "@/lib/models";
import { MEDIA_BUCKET, browserClient } from "@/lib/supabase-browser";
import type { Connections } from "@/lib/types";
import AddBrandModal from "./AddBrandModal";
import BrandLogo from "./BrandLogo";

interface CreateData {
  current: string | null;
  brands: { id: string; name: string; logo: string | null; ready: boolean; catalog: { id: string; name: string; image: string | null }[] }[];
  connections: Connections;
}

type Kind = "video" | "image" | "clone";

const KINDS: { id: Kind; title: string; text: string; tint: string; ink: string; art: string }[] = [
  { id: "video", title: "Video", text: "A short ad from an idea: a storyboard, frames you approve, then the clips.", tint: "#efeaff", ink: "#5b47b8", art: "linear-gradient(135deg,#c7b8ff,#8f7bff)" },
  { id: "image", title: "Image", text: "A post image in two versions. Keep the one you like.", tint: "#ffe9f1", ink: "#b2386a", art: "linear-gradient(135deg,#ffc2d6,#ff7a9c)" },
  { id: "clone", title: "Clone an ad", text: "Upload an ad you like. It is recreated shot for shot with your product.", tint: "#e3f3ff", ink: "#2b6a9c", art: "linear-gradient(135deg,#b9e0ff,#5fb3ff)" },
];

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

function Step({ n, title, optional, children }: { n: number; title: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <section className="rise rounded-3xl bg-white p-6 shadow-[0_10px_30px_-14px_rgba(90,70,160,0.2)] ring-1 ring-black/[0.04]" style={{ animationDelay: `${n * 60}ms` }}>
      <h2 className="text-[15px] font-semibold tracking-tight">
        <span className="mr-2 inline-grid h-6 w-6 place-items-center rounded-full bg-[#efeaff] text-xs text-[#5b47b8]">{n}</span>
        {title}
        {optional && <span className="ml-2 text-sm font-normal text-graphite">optional</span>}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const chip = (on: boolean) =>
  `flex items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm font-medium transition ${on ? "border-[#8f7bff] bg-[#efeaff]" : "border-line bg-white hover:border-ink/40"}`;

/**
 * Create: pick what to make, then who it is for (a brand, or none), what it is about and the angle.
 * Name, details, photos, logo, colours and tone come from the brand when one is picked.
 */
export default function CreateHome() {
  const router = useRouter();
  const [data, setData] = useState<CreateData | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [brandId, setBrandId] = useState<string | "none" | "">("");
  const [adding, setAdding] = useState(false);
  const [studyUrl, setStudyUrl] = useState("");
  const [picked, setPicked] = useState<string>("");
  const [angle, setAngle] = useState("");
  const [direction, setDirection] = useState("");
  const [aspect, setAspect] = useState<"4:5" | "1:1" | "9:16">("4:5");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const other = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<CreateData>("/api/create").then(setData, (e) => setError(e.message));
  }, []);

  /** Pick a brand, or none, and start the subject afresh. */
  function pickBrand(id: string) {
    setBrandId(id);
    setPicked("");
  }

  const conn = data?.connections ?? null;
  const brand = data?.brands.find((b) => b.id === brandId) ?? null;
  const items = brand?.catalog ?? [];
  // Until something is picked for this brand, its first product is.
  const chosenItem = items.some((c) => c.id === picked) ? picked : picked === "other" ? "other" : (items[0]?.id ?? "other");

  const rate = conn ? imageModel(conn.gemini ? "nano-banana" : conn.openai ? "gpt-image" : "placeholder", conn.models.image).rate : null;
  const cost =
    rate === null
      ? ""
      : kind === "image"
        ? rate
          ? `About $${(2 * rate).toFixed(2)} for two versions.`
          : "Free placeholder versions."
        : `About $${(0.03 + 6 * rate).toFixed(2)} for the storyboard and frames. You approve the frames before any clip is paid for.`;
  const chosen = ANGLES.find((a) => a.id === angle);
  const meta = KINDS.find((k) => k.id === kind);

  async function make() {
    if (!kind) return;
    if (!brandId) {
      setError("Pick a brand, or No brand.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      const copy = source.current?.files?.[0];
      if (kind === "clone" && !copy) throw new Error("Add the ad video to copy.");
      const brief = [chosen?.brief, direction.trim()].filter(Boolean).join(" ");
      form.set("mode", kind === "image" ? "image" : kind === "clone" ? "copy" : "idea");
      form.set(kind === "clone" ? "changes" : "idea", brief);
      if (kind === "clone" && copy) form.set("source", copy);
      if (brandId === "none" && studyUrl.trim()) form.set("study_url", studyUrl.trim());
      if (kind === "image") {
        form.set("aspect", aspect);
        form.set("versions", "2");
      }
      if (chosenItem !== "other" && brand) form.set("item", chosenItem);
      else {
        const name = (other.current?.querySelector('[name="product_name"]') as HTMLInputElement | null)?.value.trim() ?? "";
        const photos = (other.current?.querySelector('[name="products"]') as HTMLInputElement | null)?.files;
        if (!name && !brief && kind !== "clone") throw new Error("Say what it is about: name it, pick an angle, or describe it.");
        form.set("product_name", name);
        for (const f of Array.from(photos ?? []).slice(0, 3)) form.append("products", f);
      }
      const { id } = await api<{ id: string }>(`/api/projects?brand=${brandId}`, { form: await uploadDirect(form, conn) });
      router.push(kind === "image" ? `/v/${id}` : `/v/${id}?auto=frames`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="wash min-h-screen flex-1">
      <div className="mx-auto w-full max-w-5xl px-6 py-10 md:px-10">
        {!kind ? (
          <>
            <div className="rise">
              <h1 className="text-[34px] font-semibold tracking-tight">Create</h1>
              <p className="mt-1 text-sm text-graphite">What would you like to make?</p>
            </div>
            <ul className="mt-8 grid gap-5 sm:grid-cols-3">
              {KINDS.map((k, i) => (
                <li key={k.id} className="rise" style={{ animationDelay: `${80 + i * 60}ms` }}>
                  <button
                    onClick={() => setKind(k.id)}
                    className="group block w-full overflow-hidden rounded-3xl bg-white text-left shadow-[0_10px_30px_-14px_rgba(90,70,160,0.25)] ring-1 ring-black/[0.04] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-18px_rgba(90,70,160,0.35)]"
                  >
                    <div className="relative h-36" style={{ background: k.tint }}>
                      <div className="absolute right-6 bottom-0 h-24 w-20 rounded-t-2xl opacity-90 transition group-hover:-translate-y-1" style={{ background: k.art }} />
                      <div className="absolute right-16 bottom-0 h-16 w-14 rounded-t-2xl opacity-60" style={{ background: k.art }} />
                    </div>
                    <div className="p-5">
                      <p className="text-[17px] font-semibold tracking-tight">{k.title}</p>
                      <p className="mt-1 text-sm text-graphite">{k.text}</p>
                      <p className="mt-3 text-sm font-medium" style={{ color: k.ink }}>
                        Start →
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {error && <p className="mt-6 text-sm text-redo">{error}</p>}
          </>
        ) : (
          <>
            <div className="rise flex flex-wrap items-end justify-between gap-4">
              <div>
                <button onClick={() => setKind(null)} className="text-sm text-graphite hover:text-ink">
                  ← Create
                </button>
                <h1 className="mt-1 text-[34px] font-semibold tracking-tight">{meta?.title}</h1>
              </div>
            </div>

            <div className="mt-8 space-y-5">
              {kind === "clone" && (
                <Step n={1} title="The ad to copy">
                  <input ref={source} name="source" type="file" accept="video/*" className="field rounded-xl" />
                  <p className="mt-1.5 text-xs text-graphite">Up to 150 MB. The ad&apos;s own brand and text are never kept; only the shots, pace and feel.</p>
                </Step>
              )}

              <Step n={kind === "clone" ? 2 : 1} title="For which brand?">
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[#d9d2f5] bg-white/60 p-4 text-left transition hover:border-[#c77dff] hover:bg-white"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#efeaff] text-lg text-[#5b47b8]">+</span>
                    <span>
                      <span className="block text-sm font-semibold">Add a brand</span>
                      <span className="block text-xs text-graphite">Name it, with its website if it has one. It is saved for next time.</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={brandId === "none"}
                    onClick={() => pickBrand("none")}
                    className={`flex items-center gap-3 rounded-2xl p-4 text-left ring-2 transition ${brandId === "none" ? "bg-[#efeaff] ring-[#8f7bff]" : "bg-[#faf9fe] ring-transparent hover:ring-line"}`}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-graphite shadow-sm">○</span>
                    <span>
                      <span className="block text-sm font-semibold">No brand</span>
                      <span className="block text-xs text-graphite">A one-off. Describe it yourself, or give a website to study.</span>
                    </span>
                  </button>
                </div>
                {brandId === "none" && (
                  <div className="pop mt-3 rounded-2xl bg-[#faf9fe] p-4">
                    <label className="label" htmlFor="study-url">
                      A website to study <span className="font-normal text-graphite">optional</span>
                    </label>
                    <input id="study-url" className="field rounded-xl bg-white" inputMode="url" value={studyUrl} onChange={(e) => setStudyUrl(e.target.value)} />
                    <p className="mt-1.5 text-xs text-graphite">A competitor, a venue, a supplier. Its page is read and what it says goes into the brief; nothing is saved as a brand.</p>
                  </div>
                )}

                <p className="mt-5 text-xs font-medium text-graphite">Your brands</p>
                {!data ? (
                  <div className="mt-2 h-9 w-64 animate-pulse rounded-full bg-[#f4f2fb]" />
                ) : data.brands.length === 0 ? (
                  <p className="mt-2 text-sm text-graphite">None yet.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Brand">
                    {data.brands.map((b) => (
                      <button key={b.id} type="button" role="radio" aria-checked={brandId === b.id} onClick={() => pickBrand(b.id)} className={chip(brandId === b.id)}>
                        <BrandLogo src={b.logo} name={b.name} size={26} />
                        <span className="max-w-[14rem] truncate">{b.name.split(/[—|]/)[0].trim()}</span>
                      </button>
                    ))}
                  </div>
                )}
                {brand && (
                  <p className="mt-2 text-xs text-graphite">
                    {brand.ready ? (
                      "Its products, logo, colours and tone are used."
                    ) : (
                      <>
                        This brand is not set up yet, so little comes from it.{" "}
                        <Link href={`/brands/${brand.id}`} className="font-medium text-ink underline">
                          Set it up
                        </Link>
                        .
                      </>
                    )}
                  </p>
                )}
              </Step>

              <Step n={kind === "clone" ? 3 : 2} title="What is it about?">
                {items.length > 0 && (
                  <ul className="mb-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
                    {items.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setPicked(c.id)}
                          aria-pressed={chosenItem === c.id}
                          className={`block w-full overflow-hidden rounded-2xl bg-[#faf9fe] text-left ring-2 transition ${chosenItem === c.id ? "ring-[#8f7bff]" : "ring-transparent hover:ring-line"}`}
                        >
                          <div className="aspect-square bg-table">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {c.image ? <img src={c.image} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center px-2 text-center text-xs text-graphite">No photo</div>}
                          </div>
                          <span className="block truncate px-2.5 py-2 text-sm font-medium">{c.name}</span>
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        onClick={() => setPicked("other")}
                        aria-pressed={chosenItem === "other"}
                        className={`grid aspect-square w-full place-items-center rounded-2xl border border-dashed px-2 text-center text-sm font-medium ring-2 ${chosenItem === "other" ? "border-transparent ring-[#8f7bff]" : "border-ink/25 ring-transparent hover:border-ink/50"}`}
                      >
                        Something else
                      </button>
                    </li>
                  </ul>
                )}
                {(chosenItem === "other" || !items.length) && (
                  <div ref={other} className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="product_name">
                        What is it?
                      </label>
                      <input id="product_name" name="product_name" className="field rounded-xl" />
                      <p className="mt-1 text-xs text-graphite">The product, dish, place or service.</p>
                    </div>
                    <div>
                      <label className="label" htmlFor="products">
                        Photos of it, up to 3
                      </label>
                      <input id="products" name="products" type="file" accept="image/*" multiple className="field rounded-xl" />
                    </div>
                  </div>
                )}
              </Step>

              <Step n={kind === "clone" ? 4 : 3} title={kind === "clone" ? "What to change" : "The angle"} optional>
                {kind !== "clone" && (
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Angle">
                    {ANGLES.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        role="radio"
                        aria-checked={angle === a.id}
                        title={a.hint}
                        onClick={() => setAngle(angle === a.id ? "" : a.id)}
                        className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${angle === a.id ? "border-[#8f7bff] bg-[#efeaff]" : "border-line bg-white hover:border-ink/40"}`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
                <textarea
                  aria-label={kind === "clone" ? "What to change" : "Describe it"}
                  rows={3}
                  className="field mt-3 resize-none rounded-xl"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value)}
                />
                <p className="mt-1 text-xs text-graphite">
                  {kind === "clone"
                    ? "What should differ from the ad: the product, the setting, the words."
                    : chosen
                      ? `${chosen.hint}. Add any details, such as the offer or the season.`
                      : "Describe it in your words, or leave it empty and the AI proposes the idea."}
                </p>
                {kind === "image" && (
                  <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Image shape">
                    {(
                      [
                        ["4:5", "Feed post 4:5"],
                        ["1:1", "Square 1:1"],
                        ["9:16", "Story 9:16"],
                      ] as const
                    ).map(([v, label]) => (
                      <button key={v} type="button" role="radio" aria-checked={aspect === v} onClick={() => setAspect(v)} className={`${chip(aspect === v)} pl-3.5`}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </Step>

              {error && <p className="text-sm text-redo">{error}</p>}

              {adding && (
                <AddBrandModal
                  onClose={() => setAdding(false)}
                  onAdded={async (id) => {
                    const d = await api<CreateData>("/api/create");
                    setData(d);
                    setAdding(false);
                    pickBrand(id);
                  }}
                />
              )}

              <div className="rise flex flex-wrap items-center gap-4" style={{ animationDelay: "280ms" }}>
                <button className="btn btn-glow px-7 py-3 text-base" disabled={busy || !data} onClick={make}>
                  {busy ? (brandId === "none" && studyUrl.trim() ? "Reading the website" : "Starting") : `Create ${meta?.title.toLowerCase()}`}
                </button>
                <p className="text-xs text-graphite">{cost}</p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
