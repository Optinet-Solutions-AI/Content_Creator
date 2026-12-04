"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/models";

interface ActivityRow {
  id: string;
  at: string;
  kind: string;
  text: string;
  project_id: string | null;
  post_id: string | null;
  brand_id: string | null;
  brand: string | null;
}

interface JobRow {
  id: string;
  at: string;
  updated_at: string;
  step: string;
  model: string;
  status: "queued" | "running" | "succeeded" | "failed";
  cost: number;
  error: string | null;
  project_id: string;
  project: string;
  brand_id: string | null;
  brand: string | null;
}

interface Logs {
  brands: { id: string; name: string }[];
  activity: ActivityRow[];
  jobs: JobRow[];
}

const KIND: Record<string, string> = { video: "Video", image: "Image", post: "Post", brand: "Brand", campaign: "Campaign", settings: "Settings", social: "Accounts", account: "Accounts" };
const STATUS: Record<JobRow["status"], [string, string]> = {
  succeeded: ["Done", "bg-ok/10 text-ok"],
  failed: ["Failed", "bg-redo/10 text-redo"],
  running: ["Running", "bg-brand/10 text-brand"],
  queued: ["Waiting", "bg-table text-graphite"],
};

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Group rows under their day, newest first. */
function byDay<T extends { at: string }>(rows: T[]): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const d = day(r.at);
    out.set(d, [...(out.get(d) ?? []), r]);
  }
  return [...out];
}

/** Everything that happened: what people did, and every AI call with its cost and any error. */
export default function LogsPage() {
  const [data, setData] = useState<Logs | null>(null);
  const [tab, setTab] = useState<"activity" | "ai">("activity");
  const [brand, setBrand] = useState("all");
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<Logs>("/api/logs").then(setData, (e) => setError(e.message));
  }, []);

  const q = search.trim().toLowerCase();
  const brandOk = (id: string | null) => brand === "all" || (brand === "none" ? !id : id === brand);
  const activity = (data?.activity ?? []).filter((a) => brandOk(a.brand_id) && (kind === "all" || a.kind === kind) && (!q || a.text.toLowerCase().includes(q)));
  const jobs = (data?.jobs ?? []).filter(
    (j) =>
      brandOk(j.brand_id) &&
      (status === "all" || j.status === status) &&
      (!q || `${j.project} ${j.model} ${j.step} ${j.error ?? ""}`.toLowerCase().includes(q)),
  );
  const kinds = [...new Set((data?.activity ?? []).map((a) => a.kind))].sort();
  const spent = jobs.reduce((n, j) => n + j.cost, 0);
  const failed = jobs.filter((j) => j.status === "failed").length;

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Logs</h1>
      <p className="mt-1 text-sm text-graphite">Everything done in the app, and every call to an AI model with what it cost. Newest first.</p>

      <div className="mt-5 flex gap-1 border-b border-line" role="tablist">
        {(
          [
            ["activity", "Activity", data?.activity.length],
            ["ai", "AI calls", data?.jobs.length],
          ] as const
        ).map(([t, label, n]) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-brand text-brand" : "border-transparent text-graphite hover:text-ink"}`}
          >
            {label} {n !== undefined && <span className="text-graphite">{n}</span>}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="log-brand">
            Brand
          </label>
          <select id="log-brand" className="field py-1.5" value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="all">All brands</option>
            {data?.brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            <option value="none">No brand</option>
          </select>
        </div>
        {tab === "activity" ? (
          <div>
            <label className="label" htmlFor="log-kind">
              Type
            </label>
            <select id="log-kind" className="field py-1.5" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="all">Everything</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {KIND[k] ?? k}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="log-status">
              Result
            </label>
            <select id="log-status" className="field py-1.5" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">Any</option>
              <option value="failed">Failed</option>
              <option value="succeeded">Done</option>
              <option value="running">Running</option>
            </select>
          </div>
        )}
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="log-search">
            Search
          </label>
          <input id="log-search" className="field py-1.5" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {error && <p className="mt-4 text-sm text-redo">{error}</p>}
      {!data && !error && <p className="mt-6 text-sm text-graphite">Loading the log</p>}

      {data && tab === "activity" && (
        <>
          {activity.length === 0 && <p className="mt-6 text-sm text-graphite">Nothing matches.</p>}
          {byDay(activity).map(([d, rows]) => (
            <section key={d} className="mt-6">
              <h2 className="text-sm font-semibold text-graphite">{d}</h2>
              <ul className="mt-2 divide-y divide-line rounded-md border border-line bg-sheet">
                {rows.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                    <span className="w-16 shrink-0 text-xs text-graphite tabular-nums">{time(a.at)}</span>
                    <span className="w-20 shrink-0 text-xs font-semibold text-graphite">{KIND[a.kind] ?? a.kind}</span>
                    <span className="min-w-0 flex-1">
                      {a.text}
                      {a.project_id && (
                        <Link href={`/v/${a.project_id}`} className="ml-2 text-xs font-semibold text-brand hover:underline">
                          Open
                        </Link>
                      )}
                    </span>
                    {a.brand && <span className="shrink-0 rounded-full bg-table px-2 py-0.5 text-xs text-graphite">{a.brand}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {data && tab === "ai" && (
        <>
          <p className="mt-5 text-sm">
            <span className="font-semibold">{jobs.length}</span> calls, <span className="font-semibold">${spent.toFixed(2)}</span> spent
            {failed > 0 && (
              <>
                , <span className="font-semibold text-redo">{failed} failed</span>
              </>
            )}
            <span className="text-graphite"> (estimated from list prices)</span>
          </p>
          {jobs.length === 0 && <p className="mt-6 text-sm text-graphite">Nothing matches.</p>}
          {byDay(jobs).map(([d, rows]) => (
            <section key={d} className="mt-6">
              <h2 className="text-sm font-semibold text-graphite">{d}</h2>
              <ul className="mt-2 divide-y divide-line rounded-md border border-line bg-sheet">
                {rows.map((j) => {
                  const [label, cls] = STATUS[j.status];
                  return (
                    <li key={j.id} className="px-3 py-2.5 text-sm">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="w-16 shrink-0 text-xs text-graphite tabular-nums">{time(j.at)}</span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
                        <span className="min-w-0 flex-1">
                          {j.step} with <span className="font-medium">{j.model}</span>, for{" "}
                          <Link href={`/v/${j.project_id}`} className="font-medium text-brand hover:underline">
                            {j.project}
                          </Link>
                        </span>
                        {j.brand && <span className="shrink-0 rounded-full bg-table px-2 py-0.5 text-xs text-graphite">{j.brand}</span>}
                        <span className="w-16 shrink-0 text-right tabular-nums">{money(j.cost)}</span>
                      </div>
                      {j.error && <p className="mt-1 break-words pl-[76px] text-xs text-redo">{j.error}</p>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
