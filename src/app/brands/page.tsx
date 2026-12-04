"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import BrandLogo from "@/components/BrandLogo";
import { switchBrand, type BrandItem } from "@/components/Sidebar";

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Every brand on the account, as a list. Open one to see and edit its profile. */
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
    // Opened from "New brand" in the side menu.
    if (new URLSearchParams(window.location.search).has("add")) Promise.resolve().then(() => setAdding(true));
  }, []);
  useEffect(() => {
    if (adding) nameRef.current?.focus();
  }, [adding]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add");
    setError("");
    try {
      const { id } = await api<{ id: string }>("/api/brands", { json: { name, website } });
      router.push(`/brands/${id}`);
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

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-10 md:px-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[28px] font-semibold tracking-tight">Brands</h1>
        {!adding && (
          <button className="btn btn-go" onClick={() => setAdding(true)}>
            New brand
          </button>
        )}
      </div>

      {adding && (
        <form onSubmit={add} className="mt-8 grid gap-4 border-t border-line pt-8 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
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
              {busy === "add" ? "Adding" : "Add"}
            </button>
            <button type="button" className="btn btn-plain" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
          <p className="text-xs text-graphite sm:col-span-3">Its profile opens next, where reading the website fills in the rest.</p>
        </form>
      )}

      {error && <p className="mt-6 text-sm text-redo">{error}</p>}
      {!data && !error && <p className="mt-10 text-sm text-graphite">Loading brands</p>}
      {data?.brands.length === 0 && !adding && <p className="mt-10 text-sm text-graphite">No brands yet. Add the first one; a name or a website is enough.</p>}

      {data && data.brands.length > 0 && (
        <ul className="mt-8 border-t border-line">
          {data.brands.map((b) => {
            const inUse = b.id === data.current;
            return (
              <li key={b.id} className="border-b border-line">
                {confirm === b.id ? (
                  <div className="flex flex-wrap items-center gap-3 py-5">
                    <p className="min-w-0 flex-1 text-sm">Delete {b.name || b.website}? Its videos and images stay in the library, under No brand.</p>
                    <button className="btn btn-plain text-redo hover:border-redo" disabled={busy === b.id} onClick={() => remove(b.id)}>
                      {busy === b.id ? "Deleting" : "Delete"}
                    </button>
                    <button className="btn btn-plain" onClick={() => setConfirm(null)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="group flex items-center gap-4 py-4">
                    <Link href={`/brands/${b.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                      <BrandLogo src={b.logo} name={b.name || b.website} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium group-hover:underline">{b.name || "Unnamed brand"}</span>
                        <span className="block truncate text-sm text-graphite">{b.website.replace(/^https?:\/\//, "").replace(/\/$/, "") || "No website"}</span>
                      </span>
                      <span className="hidden shrink-0 gap-1 sm:flex" aria-hidden>
                        {b.colors.slice(0, 4).map((c) => (
                          <span key={c} className="h-3 w-3 rounded-full ring-1 ring-line" style={{ background: c }} />
                        ))}
                      </span>
                      <span className="hidden w-44 shrink-0 text-right text-sm text-graphite md:block">
                        {plural(b.videos, "video")}, {plural(b.images, "image")}
                      </span>
                    </Link>
                    <span className="flex w-32 shrink-0 items-center justify-end gap-4 text-sm">
                      {inUse ? (
                        <span className="text-graphite">In use</span>
                      ) : (
                        <button className="font-medium hover:underline" disabled={Boolean(busy)} onClick={() => switchBrand(b.id)}>
                          Use
                        </button>
                      )}
                      <button className="text-graphite hover:text-redo" onClick={() => setConfirm(b.id)}>
                        Delete
                      </button>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
