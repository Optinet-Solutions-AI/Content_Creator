"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import BrandLogo from "@/components/BrandLogo";
import Modal from "@/components/Modal";
import { switchBrand, type BrandItem } from "@/components/Sidebar";

type Filter = "all" | "ready" | "setup";
type Sort = "recent" | "name" | "content";

/** Soft pastel washes for brands that have no colours yet, picked from the name so each stays the same. */
const PASTELS = [
  ["#e9e4ff", "#ffe3f0"],
  ["#dff3ff", "#e9e4ff"],
  ["#ffeede", "#ffe3f0"],
  ["#e2f7ec", "#dff3ff"],
  ["#fff4d6", "#ffe8de"],
];

function cover(b: BrandItem): string {
  if (b.colors.length) {
    // The brand's own colours, softened so the card stays light.
    const c = [...b.colors.slice(0, 3), b.colors[0]].slice(0, 3);
    return `linear-gradient(135deg, ${c.map((x, i) => `${x}${i === 1 ? "40" : "55"}`).join(", ")})`;
  }
  const [a, z] = PASTELS[[...(b.name || b.website)].reduce((n, ch) => n + ch.charCodeAt(0), 0) % PASTELS.length];
  return `linear-gradient(135deg, ${a}, ${z})`;
}

/** Ready means the AI has enough to work with: a website or name, and products to make content about. */
const ready = (b: BrandItem) => Boolean((b.name || b.website) && b.items > 0);
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Every brand as a card. Search, filter and sort; open a card for that brand's profile. */
export default function Brands() {
  const router = useRouter();
  const [data, setData] = useState<{ current: string | null; brands: BrandItem[] } | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<BrandItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = () => api<{ current: string | null; brands: BrandItem[] }>("/api/brands").then(setData, (e) => setError(e.message));
  useEffect(() => {
    load();
    if (new URLSearchParams(window.location.search).has("add")) Promise.resolve().then(() => setAdding(true));
  }, []);
  // Any click elsewhere closes a card's menu.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (data?.brands ?? []).filter(
      (b) => (!q || `${b.name} ${b.website}`.toLowerCase().includes(q)) && (filter === "all" || (filter === "ready" ? ready(b) : !ready(b))),
    );
    return list.sort((a, b) =>
      sort === "name"
        ? (a.name || a.website).localeCompare(b.name || b.website)
        : sort === "content"
          ? b.videos + b.images - (a.videos + a.images)
          : (b.updated_at ?? "").localeCompare(a.updated_at ?? ""),
    );
  }, [data, query, filter, sort]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>("/api/brands", { json: { name, website } });
      router.push(`/brands/${id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/brands/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const all = data?.brands ?? [];
  const counts: Record<Filter, number> = { all: all.length, ready: all.filter(ready).length, setup: all.filter((b) => !ready(b)).length };

  return (
    <div className="wash min-h-screen flex-1">
      <div className="mx-auto w-full max-w-6xl px-6 py-10 md:px-10">
        <div className="rise flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[34px] font-semibold tracking-tight">Brands</h1>
            <p className="mt-1 text-sm text-graphite">{data ? `${plural(all.length, "brand")}. Open one to see its products, look and voice.` : "Loading"}</p>
          </div>
          <button className="btn btn-glow px-5 py-2.5" onClick={() => setAdding(true)}>
            + Add brand
          </button>
        </div>

        <div className="rise mt-8 flex flex-wrap items-center gap-3 rounded-3xl bg-white/70 p-2.5 shadow-[0_8px_30px_-12px_rgba(90,70,160,0.18)] ring-1 ring-white backdrop-blur" style={{ animationDelay: "60ms" }}>
          <label className="relative min-w-56 flex-1">
            <span className="sr-only">Search brands</span>
            <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-graphite" aria-hidden>
              ⌕
            </span>
            <input
              type="search"
              className="w-full rounded-full bg-[#f4f2fb] py-2.5 pr-4 pl-10 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#c77dff]/40"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="flex gap-1 rounded-full bg-[#f4f2fb] p-1" role="group" aria-label="Show">
            {(
              [
                ["all", "All"],
                ["ready", "Ready"],
                ["setup", "Needs setup"],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-3.5 py-1.5 text-sm transition-all ${filter === f ? "bg-white font-medium text-ink shadow-sm" : "text-graphite hover:text-ink"}`}
              >
                {label} <span className="text-graphite">{counts[f]}</span>
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 pr-2 text-sm text-graphite">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-full bg-[#f4f2fb] px-3.5 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-[#c77dff]/40">
              <option value="recent">Recently edited</option>
              <option value="name">Name, A to Z</option>
              <option value="content">Most content</option>
            </select>
          </label>
        </div>

        {error && !adding && !deleting && <p className="mt-6 text-sm text-redo">{error}</p>}

        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((b, i) => {
            const inUse = b.id === data?.current;
            return (
              <li key={b.id} className="rise relative" style={{ animationDelay: `${100 + i * 50}ms` }}>
                <Link
                  href={`/brands/${b.id}`}
                  className="group block overflow-hidden rounded-3xl bg-white shadow-[0_10px_30px_-14px_rgba(90,70,160,0.25)] ring-1 ring-black/[0.04] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-18px_rgba(90,70,160,0.35)]"
                >
                  <div className="relative h-28" style={{ background: cover(b) }}>
                    {inUse && <span className="absolute top-3 left-3 rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium backdrop-blur">In use</span>}
                  </div>
                  <div className="px-5 pb-5">
                    <div className="-mt-8 inline-block rounded-2xl bg-white p-1.5 shadow-sm">
                      <BrandLogo src={b.logo} name={b.name || b.website} size={52} />
                    </div>
                    <p className="mt-3 truncate text-[17px] font-semibold tracking-tight">{b.name || "Unnamed brand"}</p>
                    <p className="truncate text-sm text-graphite">{b.website.replace(/^https?:\/\//, "").replace(/\/$/, "") || "No website yet"}</p>
                    <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-full bg-[#efeaff] px-2.5 py-1 text-[#5b47b8]">{plural(b.items, "product")}</span>
                      <span className="rounded-full bg-[#ffe9f1] px-2.5 py-1 text-[#b2386a]">{plural(b.videos, "video")}</span>
                      <span className="rounded-full bg-[#e3f3ff] px-2.5 py-1 text-[#2b6a9c]">{plural(b.images, "image")}</span>
                      {!ready(b) && <span className="rounded-full bg-[#fff3d6] px-2.5 py-1 text-[#8a6100]">Needs setup</span>}
                    </div>
                  </div>
                </Link>

                <button
                  className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full bg-white/80 text-graphite backdrop-blur transition hover:bg-white hover:text-ink"
                  aria-label={`More for ${b.name || b.website}`}
                  aria-expanded={menu === b.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenu(menu === b.id ? null : b.id);
                  }}
                >
                  ⋯
                </button>
                {menu === b.id && (
                  <div className="pop absolute top-12 right-3 z-10 w-48 overflow-hidden rounded-2xl bg-white py-1.5 text-sm shadow-[0_20px_40px_-12px_rgba(80,60,140,0.35)] ring-1 ring-black/5">
                    <Link href={`/brands/${b.id}`} className="block px-4 py-2 hover:bg-[#f4f2fb]">
                      Open profile
                    </Link>
                    {!inUse && (
                      <button className="block w-full px-4 py-2 text-left hover:bg-[#f4f2fb]" onClick={() => switchBrand(b.id)}>
                        Make content for it
                      </button>
                    )}
                    <button className="block w-full px-4 py-2 text-left text-redo hover:bg-[#fff0f0]" onClick={() => setDeleting(b)}>
                      Delete
                    </button>
                  </div>
                )}
              </li>
            );
          })}

          {data && (
            <li className="rise" style={{ animationDelay: `${100 + shown.length * 50}ms` }}>
              <button
                onClick={() => setAdding(true)}
                className="grid h-full min-h-[236px] w-full place-items-center rounded-3xl border-2 border-dashed border-[#d9d2f5] bg-white/40 text-graphite transition-all hover:border-[#c77dff] hover:bg-white/70 hover:text-ink"
              >
                <span className="text-center">
                  <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-white text-xl shadow-sm">+</span>
                  <span className="mt-3 block text-sm font-medium">Add a brand</span>
                </span>
              </button>
            </li>
          )}
        </ul>

        {data && all.length > 0 && shown.length === 0 && <p className="mt-2 text-sm text-graphite">No brands match. Clear the search or pick All.</p>}
      </div>

      {adding && (
        <Modal title="Add a brand" onClose={() => (setAdding(false), setError(""))}>
          <form onSubmit={add} className="space-y-4">
            <div>
              <label className="label" htmlFor="nb-name">
                Name
              </label>
              <input id="nb-name" className="field rounded-xl" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="nb-site">
                Website <span className="font-normal text-graphite">optional</span>
              </label>
              <input id="nb-site" className="field rounded-xl" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} />
              <p className="mt-1.5 text-xs text-graphite">With a website, its profile can read products, colours and voice from it. Without one, fill them in by hand or leave them empty.</p>
            </div>
            {error && <p className="text-sm text-redo">{error}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn rounded-full px-4 text-graphite hover:text-ink" onClick={() => setAdding(false)}>
                Cancel
              </button>
              <button className="btn btn-glow px-5" disabled={busy || !name.trim()}>
                {busy ? "Adding" : "Add brand"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal title={`Delete ${deleting.name || deleting.website}?`} onClose={() => setDeleting(null)}>
          <p className="text-sm text-graphite">Its videos and images stay in Assets, under No brand. Its folders are removed.</p>
          {error && <p className="mt-3 text-sm text-redo">{error}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button className="btn rounded-full px-4 text-graphite hover:text-ink" onClick={() => setDeleting(null)}>
              Keep it
            </button>
            <button className="btn rounded-full bg-redo px-5 text-white hover:brightness-110" disabled={busy} onClick={remove}>
              {busy ? "Deleting" : "Delete brand"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
