"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { switchBrand, type BrandItem } from "@/components/Sidebar";

/** Every brand on the account: add one, switch to one, edit or delete it. */
export default function Brands() {
  const router = useRouter();
  const [data, setData] = useState<{ current: string | null; brands: BrandItem[] } | null>(null);
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  const load = () => api<{ current: string | null; brands: BrandItem[] }>("/api/brands").then(setData, (e) => setError(e.message));
  useEffect(() => {
    load();
    // Opened from "+ Add a brand" in the side menu.
    if (new URLSearchParams(window.location.search).has("add")) {
      Promise.resolve().then(() => {
        setAdding(true);
        nameRef.current?.focus();
      });
    }
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add");
    setError("");
    try {
      await api("/api/brands", { json: { name, website } });
      // The new brand is now the one in use; the Brand page reads its website.
      router.push("/brand");
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  async function remove(id: string) {
    setBusy(id);
    setError("");
    try {
      await api(`/api/brands/${id}`, { method: "DELETE" });
      setConfirm(null);
      if (id === data?.current) window.location.reload();
      else await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function edit(id: string) {
    setBusy(id);
    await api(`/api/brands/${id}`, { method: "POST" }).catch(() => {});
    router.push("/brand");
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Brands</h1>
          <p className="mt-1 text-sm text-graphite">Each brand has its own website, products, voice and library. The one in use is picked in the side menu.</p>
        </div>
        {!adding && (
          <button className="btn btn-go" onClick={() => (setAdding(true), setTimeout(() => nameRef.current?.focus(), 0))}>
            Add a brand
          </button>
        )}
      </div>

      {adding && (
        <form onSubmit={add} className="mt-5 grid gap-3 rounded-lg border border-line bg-sheet p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className="label" htmlFor="nb-name">
              Name
            </label>
            <input id="nb-name" ref={nameRef} className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="nb-site">
              Website
            </label>
            <input id="nb-site" className="field" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <button className="btn btn-go" disabled={busy === "add" || (!name.trim() && !website.trim())}>
              {busy === "add" ? "Adding" : "Add and set up"}
            </button>
            <button type="button" className="btn btn-plain" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
          <p className="text-xs text-graphite sm:col-span-3">Next, the Brand page reads the website for its products, logo, colours and voice.</p>
        </form>
      )}

      {error && <p className="mt-4 text-sm text-redo">{error}</p>}
      {!data && !error && <p className="mt-6 text-sm text-graphite">Loading brands</p>}
      {data?.brands.length === 0 && !adding && (
        <div className="mt-6 max-w-xl rounded-lg border border-dashed border-ink/30 p-8">
          <p className="text-lg font-semibold">No brands yet.</p>
          <p className="mt-2 text-sm text-graphite">Add the first one: its name and website are enough to start.</p>
        </div>
      )}

      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.brands.map((b) => {
          const inUse = b.id === data.current;
          return (
            <li key={b.id} className={`flex flex-col rounded-lg border bg-sheet p-4 ${inUse ? "border-brand ring-1 ring-brand/30" : "border-line"}`}>
              <div className="flex items-start gap-3">
                {b.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.logo} alt="" className="h-12 w-12 shrink-0 rounded-md border border-line bg-table object-contain p-1" />
                ) : (
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-table text-lg font-bold text-graphite">
                    {(b.name || b.website || "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{b.name || "Unnamed brand"}</p>
                  <p className="truncate text-xs text-graphite">{b.website.replace(/^https?:\/\//, "") || "No website yet"}</p>
                  {b.colors.length > 0 && (
                    <div className="mt-1.5 flex gap-1">
                      {b.colors.slice(0, 5).map((c) => (
                        <span key={c} className="h-3.5 w-3.5 rounded-full border border-line" style={{ background: c }} title={c} />
                      ))}
                    </div>
                  )}
                </div>
                {inUse && <span className="shrink-0 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">In use</span>}
              </div>
              <p className="mt-3 text-xs text-graphite">
                {b.videos} {b.videos === 1 ? "video" : "videos"}, {b.images} {b.images === 1 ? "image" : "images"}, {b.items} {b.items === 1 ? "product" : "products"}
              </p>

              {confirm === b.id ? (
                <div className="mt-3 rounded-md bg-redo/5 p-3 text-sm">
                  <p>
                    Delete <span className="font-semibold">{b.name || b.website}</span>? Its videos and images stay in the library under No brand. Its folders are
                    removed.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button className="btn btn-plain border-redo text-redo" disabled={busy === b.id} onClick={() => remove(b.id)}>
                      {busy === b.id ? "Deleting" : "Delete"}
                    </button>
                    <button className="btn btn-plain" onClick={() => setConfirm(null)}>
                      Keep it
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  {!inUse && (
                    <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => switchBrand(b.id)}>
                      Use
                    </button>
                  )}
                  <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => edit(b.id)}>
                    Edit
                  </button>
                  <Link className="btn btn-plain" href={`/library?brand=${b.id}`}>
                    Library
                  </Link>
                  <button className="ml-auto text-sm font-medium text-graphite hover:text-redo" onClick={() => setConfirm(b.id)}>
                    Delete
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
