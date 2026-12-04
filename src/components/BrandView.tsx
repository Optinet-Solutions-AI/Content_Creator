"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Suspense } from "react";
import ConnectedAccounts from "./ConnectedAccounts";
import BrandLogo from "./BrandLogo";
import { switchBrand } from "./Sidebar";
import { api } from "@/lib/api";
import type { Brand, CatalogItem } from "@/lib/types";

type BrandWithLogo = Brand & { logo: string | null };
type Form = Omit<Brand, "id" | "owner" | "logo_path" | "updated_at" | "catalog">;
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
  differentiator: "",
  words_use: "",
  words_avoid: "",
  competitors: "",
  colors: [],
};

const VOICE: [TextKey, string, string][] = [
  ["words_use", "Words and phrases you like", "Read from your website. The AI leans on these in captions and on-screen text."],
  ["words_avoid", "Words you never use", "Such as cheap, luxury, or a competitor's slogan."],
];

const COMPETE: [TextKey, string, string][] = [
  ["differentiator", "What makes you different", "Read from your website. Every angle builds on this."],
  ["competitors", "Competitors", "Names or websites. The AI keeps clear of their style and never names them."],
];

/** How complete the brand is, by what the AI actually uses, out of 100. */
function completeness(f: Form, saved: BrandWithLogo | null): { score: number; missing: string[] } {
  const checks: [boolean, string, number][] = [
    [Boolean(f.website && f.name), "your website", 15],
    [Boolean(saved?.catalog?.length), "what you sell", 20],
    [Boolean(saved?.logo), "a logo", 10],
    [f.colors.length > 0, "colours", 5],
    [Boolean(f.what_they_sell && f.audience), "who buys", 15],
    [Boolean(f.tone), "tone of voice", 10],
    [Boolean(f.differentiator), "what makes you different", 10],
    [Boolean(f.words_use || f.words_avoid), "words to use or avoid", 10],
    [Boolean(f.competitors), "competitors", 5],
  ];
  return { score: checks.reduce((n, [ok, , w]) => n + (ok ? w : 0), 0), missing: checks.filter(([ok]) => !ok).map(([, label]) => label) };
}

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

/** True when two addresses are the same site, ignoring https, www and a trailing slash; null if either is empty. */
function sameSite(a: string, b: string): boolean | null {
  const host = (u: string) => u.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  if (!host(a) || !host(b)) return null;
  return host(a) === host(b);
}

/** One part of the profile: its name on the left, its content on the right. Stacks on phones. */
function Part({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-3 border-t border-line py-8 md:grid-cols-[200px_1fr]">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        {hint && <p className="mt-1 text-xs leading-relaxed text-graphite">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/**
 * A brand's profile: read from its website, corrected by hand, used by every video, image and caption made for it.
 * With brandId it edits that brand (opened from the Brands list); without, the brand in use.
 */
export default function BrandView({ brandId }: { brandId?: string }) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [saved, setSaved] = useState<BrandWithLogo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [inUse, setInUse] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const q = brandId ? `?brand=${brandId}` : "";

  useEffect(() => {
    api<{ brand: BrandWithLogo | null }>(`/api/brand${q}`).then(
      ({ brand }) => {
        if (brand) {
          setSaved(brand);
          setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, brand[k as keyof Form] ?? EMPTY[k as keyof Form]])) as Form);
        }
        setLoaded(true);
      },
      (e) => {
        setError(e.message);
        setLoaded(true);
      },
    );
    api<{ current: string | null }>("/api/brands").then((d) => setInUse(d.current), () => {});
  }, [q]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const dirty = saved ? (Object.keys(EMPTY) as (keyof Form)[]).some((k) => JSON.stringify(form[k]) !== JSON.stringify(saved[k] ?? EMPTY[k])) : JSON.stringify(form) !== JSON.stringify(EMPTY);

  async function save(next: Form = form) {
    const { brand } = await api<{ brand: BrandWithLogo }>(`/api/brand${q}`, { method: "PUT", json: next });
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
      const { logo, logo_source, catalog, ...facts } = await api<Partial<Form> & { logo: string | null; logo_source: string | null; catalog: CatalogItem[] }>(
        `/api/brand/read${q}`,
        { json: { url: form.website } },
      );
      // A different website is a different business: everything is replaced by what that site says.
      // Reading the same website again only fills what is empty, so anything typed by hand is kept.
      const newSite = sameSite(saved?.website ?? "", form.website) === false;
      const next: Form = newSite ? { ...EMPTY, website: form.website } : { ...form };
      let filled = 0;
      for (const [k, v] of Object.entries(facts) as [keyof Form, Form[keyof Form]][]) {
        if (!(k in EMPTY) || k === "website") continue;
        const empty = Array.isArray(next[k]) ? !(next[k] as string[]).length : !next[k];
        const has = Array.isArray(v) ? v.length > 0 : Boolean(v);
        if (empty && has) {
          (next as Record<string, unknown>)[k] = v;
          filled++;
        }
      }
      setForm(next);
      await save(next);
      const itemsNote = catalog.length ? ` Found ${catalog.length} products, with ${catalog.reduce((n, c) => n + c.images.length, 0)} photos.` : "";
      const logoNote = logo
        ? logo_source === "wordmark"
          ? " No logo was found, so a text logo was made from the name; upload the real one to replace it."
          : " The logo was taken from the website's header."
        : "";
      setNote(
        (newSite
          ? `New website, so the brand was replaced: ${filled} fields filled and saved.`
          : filled
            ? `Filled ${filled} fields and saved. Anything typed by hand was kept.`
            : "Nothing new to fill in.") + itemsNote + logoNote,
      );
    });

  if (!loaded) return <p className="px-8 py-10 text-sm text-graphite">Opening the brand</p>;

  const { score, missing } = completeness(form, saved);
  const id = saved?.id ?? brandId;
  const using = Boolean(id && inUse === id);
  const field = (k: TextKey, label: string, wide = false, hint?: string) => (
    <div key={k} className={wide ? "sm:col-span-2" : ""}>
      <label className="label" htmlFor={`b-${k}`}>
        {label}
      </label>
      {wide ? (
        <textarea id={`b-${k}`} rows={2} className="field" value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
      ) : (
        <input id={`b-${k}`} className="field" value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
      )}
      {hint && <p className="mt-1.5 text-xs text-graphite">{hint}</p>}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-6 pt-8 md:px-10">
      <Link href="/brands" className="text-sm text-graphite hover:text-ink">
        Brands
      </Link>

      <header className="mt-6 flex flex-wrap items-center gap-5 pb-8">
        <BrandLogo src={saved?.logo ?? null} name={form.name} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[28px] font-semibold tracking-tight">{form.name || "New brand"}</h1>
          <p className="mt-0.5 truncate text-sm text-graphite">{form.website.replace(/^https?:\/\//, "").replace(/\/$/, "") || "No website yet"}</p>
        </div>
        {saved &&
          (using ? (
            <span className="text-sm text-graphite">In use</span>
          ) : (
            <button className="btn btn-plain" onClick={() => switchBrand(saved.id)}>
              Use this brand
            </button>
          ))}
      </header>

      <div className="flex items-center gap-4 pb-8">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-table" role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} aria-label="Brand complete">
          <div className="h-full rounded-full bg-ink" style={{ width: `${score}%` }} />
        </div>
        <p className="shrink-0 text-xs text-graphite">
          {score}% complete{missing.length > 0 && `. Add ${missing.slice(0, 2).join(" and ")}`}
        </p>
      </div>

      <Part title="Website" hint="Reading it fills in everything below. About $0.01.">
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="b-website">
            Website
          </label>
          <input id="b-website" className="field" inputMode="url" value={form.website} onChange={(e) => set({ website: e.target.value })} />
          <button className="btn btn-go shrink-0" disabled={!form.website.trim() || Boolean(busy)} onClick={readSite}>
            {busy === "Reading" ? "Reading" : "Read website"}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-graphite">No website? Fill in the details below by hand.</p>
        {note && <p className="mt-3 text-sm text-ok">{note}</p>}
      </Part>

      <Part title="Products" hint="Found on the website. Videos and images are made about these.">
        {saved?.catalog?.length ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
            {saved.catalog.map((c) => (
              <li key={c.id} className="group relative">
                <div className="aspect-square overflow-hidden rounded-md bg-table">
                  {c.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/files/${c.images[0]}`} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-xs text-graphite">No photo</div>
                  )}
                </div>
                <p className="mt-2 truncate text-sm" title={c.description}>
                  {c.name}
                </p>
                <button
                  className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-sheet/90 text-sm text-ink opacity-0 shadow-sm group-hover:opacity-100 focus:opacity-100"
                  aria-label={`Remove ${c.name}`}
                  onClick={() =>
                    run("Saving", async () => {
                      const { brand } = await api<{ brand: BrandWithLogo }>(`/api/brand${q}`, { method: "PUT", json: { catalog: saved.catalog!.filter((x) => x.id !== c.id) } });
                      setSaved(brand);
                    })
                  }
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-graphite">None yet. Read the website to find them.</p>
        )}
      </Part>

      <Part title="Look" hint="Used in every video and image.">
        <div className="grid gap-8 sm:grid-cols-[1fr_180px]">
          <div>
            <p className="label">Colours</p>
            <div className="flex flex-wrap items-center gap-3">
              {form.colors.map((c, i) => (
                <div key={i} className="group relative">
                  <label className="block h-10 w-10 cursor-pointer rounded-full ring-1 ring-line" style={{ background: c }} title={c}>
                    <input
                      type="color"
                      value={c}
                      onChange={(e) => set({ colors: form.colors.map((x, j) => (j === i ? e.target.value : x)) })}
                      className="sr-only"
                      aria-label={`Colour ${i + 1}, ${c}`}
                    />
                  </label>
                  <button
                    className="absolute -top-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-ink text-[10px] text-white opacity-0 group-hover:opacity-100 focus:opacity-100"
                    aria-label={`Remove ${c}`}
                    onClick={() => set({ colors: form.colors.filter((_, j) => j !== i) })}
                  >
                    ×
                  </button>
                </div>
              ))}
              {form.colors.length < 8 && (
                <button
                  className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-ink/25 text-lg text-graphite hover:border-ink/50 hover:text-ink"
                  aria-label="Add a colour"
                  onClick={() => set({ colors: [...form.colors, "#888888"] })}
                >
                  +
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-graphite">Click a colour to change it.</p>
          </div>
          <div>
            <p className="label">Logo</p>
            <label className="btn btn-plain w-full cursor-pointer">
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
                    const { brand } = await api<{ brand: BrandWithLogo }>(`/api/brand/logo${q}`, { form: fd });
                    setSaved(brand);
                  });
                }}
              />
            </label>
            <p className="mt-1.5 text-xs text-graphite">Placed in the corner of every finished video.</p>
          </div>
        </div>
      </Part>

      <Part title="About">
        <div className="grid gap-4 sm:grid-cols-2">{ABOUT.map(([k, label, , wide]) => field(k, label, wide))}</div>
      </Part>

      <Part title="Voice" hint="How the captions and on-screen text sound.">
        <div className="grid gap-4 sm:grid-cols-2">{VOICE.map(([k, label, hint]) => field(k, label, true, hint))}</div>
      </Part>

      <Part title="Competition">
        <div className="grid gap-4 sm:grid-cols-2">{COMPETE.map(([k, label, hint]) => field(k, label, true, hint))}</div>
      </Part>

      {saved && (
        <Part title="Social profiles" hint="Optional.">
          <div className="grid gap-4 sm:grid-cols-2">{SOCIAL.map(([k, label]) => field(k, label))}</div>
        </Part>
      )}

      {saved && (
        <Suspense>
          <ConnectedAccounts />
        </Suspense>
      )}

      {error && <p className="mt-4 text-sm text-redo">{error}</p>}

      <div className="sticky bottom-0 mt-8 flex items-center gap-3 border-t border-line bg-sheet/95 py-4 backdrop-blur">
        <span className="text-xs text-graphite">{dirty ? "Unsaved changes" : saved ? `Saved ${new Date(saved.updated_at).toLocaleString()}` : "Not saved yet"}</span>
        <div className="ml-auto flex gap-2">
          {(dirty || !saved) && (
            <button className="btn btn-go" disabled={!form.name.trim() || Boolean(busy)} onClick={() => run("Saving", () => save())}>
              {busy === "Saving" ? "Saving" : "Save"}
            </button>
          )}
          {saved && !dirty && (
            <Link href="/create" className="btn btn-go">
              Start creating
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
