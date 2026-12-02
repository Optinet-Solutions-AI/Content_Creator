"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Brand } from "@/lib/types";

type BrandWithLogo = Brand & { logo: string | null };
type Form = Omit<Brand, "id" | "owner" | "logo_path" | "updated_at">;
type TextKey = Exclude<keyof Form, "colors">;

const EMPTY: Form = {
  name: "",
  website: "",
  instagram: "",
  facebook: "",
  tiktok: "",
  linkedin: "",
  what_they_sell: "",
  products: "",
  audience: "",
  tone: "",
  market: "",
  industry: "",
  colors: [],
};

const SOCIAL: [TextKey, string, string][] = [
  ["instagram", "Instagram", "https://instagram.com/yourbrand"],
  ["facebook", "Facebook", "https://facebook.com/yourbrand"],
  ["tiktok", "TikTok", "https://tiktok.com/@yourbrand"],
  ["linkedin", "LinkedIn", "https://linkedin.com/company/yourbrand"],
];

const ABOUT: [TextKey, string, string, boolean][] = [
  ["name", "Business name", "Flow Residence", false],
  ["what_they_sell", "What you sell", "Jungle bungalows with private pools in Thailand", false],
  ["products", "Main products or services", "Pool villa, garden bungalow, airport transfer", true],
  ["audience", "Who buys", "Couples aged 25 to 45 looking for a quiet escape", false],
  ["tone", "Tone of voice", "Calm, warm, unhurried", false],
  ["market", "Market", "Thailand, visitors from Europe and Australia", false],
  ["industry", "Industry", "Hospitality", false],
];

/** The brand profile: read from the website, corrected by hand, used by every caption and quality check. */
export default function BrandView() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [saved, setSaved] = useState<BrandWithLogo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ brand: BrandWithLogo | null }>("/api/brand").then(
      ({ brand }) => {
        if (brand) {
          setSaved(brand);
          setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, brand[k as keyof Form]])) as Form);
        }
        setLoaded(true);
      },
      (e) => {
        setError(e.message);
        setLoaded(true);
      },
    );
  }, []);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = saved ? (Object.keys(EMPTY) as (keyof Form)[]).some((k) => JSON.stringify(form[k]) !== JSON.stringify(saved[k])) : JSON.stringify(form) !== JSON.stringify(EMPTY);

  async function save(next: Form = form) {
    const { brand } = await api<{ brand: BrandWithLogo }>("/api/brand", { method: "PUT", json: next });
    setSaved(brand);
  }

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    setNote("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const readSite = () =>
    run("Reading", async () => {
      const { logo, logo_source, ...facts } = await api<Partial<Form> & { logo: string | null; logo_source: string | null }>("/api/brand/read", {
        json: { url: form.website },
      });
      // Fill only what is empty, so anything typed by hand is kept.
      const next = { ...form };
      let filled = 0;
      for (const [k, v] of Object.entries(facts) as [keyof Form, Form[keyof Form]][]) {
        const empty = Array.isArray(next[k]) ? !(next[k] as string[]).length : !next[k];
        const has = Array.isArray(v) ? v.length > 0 : Boolean(v);
        if (empty && has) {
          (next as Record<string, unknown>)[k] = v;
          filled++;
        }
      }
      setForm(next);
      await save(next);
      const logoNote = logo
        ? logo_source === "wordmark"
          ? " No logo could be found on the site, so a simple text logo was made from its name; upload your real logo to replace it."
          : " The logo was cut out of your website's header, as it appears there."
        : "";
      setNote(
        (filled ? `Filled ${filled} fields from the website and saved. Anything you had typed was kept.` : "The website added nothing new to the text fields.") + logoNote,
      );
    });

  if (!loaded) return <p className="px-5 py-8 text-sm text-graphite">Opening the brand</p>;

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-6">
      <h1 className="text-2xl font-bold tracking-tight">Brand</h1>
      <p className="mt-1 text-sm text-graphite">Start with your website. The rest is read from it, and every caption and quality check uses what is here.</p>

      <section className="mt-6 rounded-lg border border-line bg-sheet p-5">
        <label className="label" htmlFor="b-website">
          Website
        </label>
        <div className="flex gap-2">
          <input id="b-website" className="field" placeholder="flowresidence.com" value={form.website} onChange={(e) => set({ website: e.target.value })} />
          <button className="btn btn-go shrink-0" disabled={!form.website.trim() || Boolean(busy)} onClick={readSite}>
            {busy === "Reading" ? "Reading the website" : "Read my website, about $0.01"}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-graphite">No website? Leave it empty and fill in the details below, with your Instagram or Facebook page.</p>
        {note && <p className="mt-3 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok">{note}</p>}
      </section>

      <section className="mt-5 rounded-lg border border-line bg-sheet p-5">
        <h2 className="text-base font-bold">Colours and logo</h2>
        <p className="mt-0.5 text-xs text-graphite">Read from your website. Change any colour or upload a different logo. Both are used in every video and image.</p>
        <div className="mt-3 grid gap-5 sm:grid-cols-[1fr_200px]">
          <div>
            <p className="label">Brand colours</p>
            <div className="flex flex-wrap items-center gap-2">
              {form.colors.map((c, i) => (
                <div key={i} className="flex items-center gap-1.5 rounded-md border border-line py-1 pr-1 pl-1.5">
                  <input
                    type="color"
                    value={c}
                    onChange={(e) => set({ colors: form.colors.map((x, j) => (j === i ? e.target.value : x)) })}
                    className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                    aria-label={`Colour ${i + 1}`}
                  />
                  <span className="font-mono text-xs">{c}</span>
                  <button className="px-1 text-sm text-graphite hover:text-redo" aria-label={`Remove ${c}`} onClick={() => set({ colors: form.colors.filter((_, j) => j !== i) })}>
                    ×
                  </button>
                </div>
              ))}
              {form.colors.length < 8 && (
                <button className="btn btn-plain px-2.5 py-1" onClick={() => set({ colors: [...form.colors, "#3b5bdb"] })}>
                  Add colour
                </button>
              )}
            </div>
          </div>
          <div>
            <p className="label">Logo</p>
            <div
              className="grid h-20 place-items-center rounded-md border border-line"
              // A checkerboard, so white and dark logos both stay visible.
              style={{ background: "repeating-conic-gradient(#c9d1d9 0% 25%, #eef1f4 0% 50%) 50% / 16px 16px" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {saved?.logo ? <img src={saved.logo} alt="Your logo" className="max-h-16 max-w-[180px] object-contain" /> : <span className="text-xs text-graphite">No logo yet</span>}
            </div>
            <label className="btn btn-plain mt-2 w-full cursor-pointer">
              {busy === "Uploading" ? "Uploading" : saved?.logo ? "Change logo" : "Upload logo"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                disabled={Boolean(busy)}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  run("Uploading", async () => {
                    if (!saved) await save();
                    const fd = new FormData();
                    fd.set("logo", file);
                    const { brand } = await api<{ brand: BrandWithLogo }>("/api/brand/logo", { form: fd });
                    setSaved(brand);
                  });
                }}
              />
            </label>
            <p className="mt-1 text-xs text-graphite">Placed in the corner of every finished video, unless you add a different one when creating it.</p>
          </div>
        </div>
      </section>

      <section className="mt-5 rounded-lg border border-line bg-sheet p-5">
        <h2 className="text-base font-bold">Social profiles</h2>
        <p className="mt-0.5 text-xs text-graphite">Found on your website when it links to them. Check they are yours.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {SOCIAL.map(([k, label, ph]) => (
            <div key={k}>
              <label className="label" htmlFor={`b-${k}`}>
                {label}
              </label>
              <input id={`b-${k}`} className="field" placeholder={ph} value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
            </div>
          ))}
        </div>
      </section>


      <section className="mt-5 rounded-lg border border-line bg-sheet p-5">
        <h2 className="text-base font-bold">About the business</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {ABOUT.map(([k, label, ph, wide]) => (
            <div key={k} className={wide ? "sm:col-span-2" : ""}>
              <label className="label" htmlFor={`b-${k}`}>
                {label}
              </label>
              {wide ? (
                <textarea id={`b-${k}`} rows={2} className="field" placeholder={ph} value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
              ) : (
                <input id={`b-${k}`} className="field" placeholder={ph} value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
              )}
            </div>
          ))}
        </div>
      </section>


      {error && <p className="mt-4 rounded-md border border-redo/30 bg-redo/10 px-3 py-2 text-sm text-redo">{error}</p>}

      <div className="sticky bottom-0 mt-5 flex items-center gap-3 border-t border-line bg-table/95 py-3 backdrop-blur">
        <span className="text-xs text-graphite">{dirty ? "Unsaved changes" : saved ? `Saved ${new Date(saved.updated_at).toLocaleString()}` : "Not saved yet"}</span>
        <button className="btn btn-go ml-auto" disabled={!dirty || Boolean(busy)} onClick={() => run("Saving", () => save())}>
          {busy === "Saving" ? "Saving" : "Save brand"}
        </button>
      </div>
    </div>
  );
}
