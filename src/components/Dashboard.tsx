"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PLATFORM_NAME } from "@/lib/types";
import BrandLogo from "./BrandLogo";

interface Data {
  totals: { brands: number; videos: number; images: number; inProgress: number; running: number; spentMonth: number; spentToday: number };
  brands: { id: string; name: string; logo: string | null; colors: string[]; products: number; videos: number; images: number; spent: number; ready: boolean }[];
  recent: { id: string; title: string; kind: "video" | "image"; done: boolean; cover: string | null; created_at: string; brand: string | null }[];
  week: { id: string; at: string; status: string; platforms: string[]; title: string; brand: string | null }[];
  attention: { drafts: number; failed: number; setup: number };
  activity: { id: string; at: string; text: string; project_id: string | null; brand: string | null }[];
}

const money = (n: number) => `$${n.toFixed(2)}`;

function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

function when(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
}

/** A rounded white panel. */
function Panel({ title, to, action, children, delay = 0, className = "" }: { title: string; to?: string; action?: string; children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <section className={`rise rounded-3xl bg-white p-6 shadow-[0_10px_30px_-14px_rgba(90,70,160,0.2)] ring-1 ring-black/[0.04] ${className}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        {to && (
          <Link href={to} className="text-sm text-[#5b47b8] hover:underline">
            {action ?? "See all"}
          </Link>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const STATUS: Record<string, string> = { draft: "Draft", scheduled: "Scheduled", posted: "Posted" };

/** The overview across every brand: numbers, brands, recent work, this week's posts, spend and what needs attention. */
export default function Dashboard() {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Data>("/api/dashboard").then(setD, (e) => setError(e.message));
  }, []);

  if (error) return <p className="px-6 py-10 text-sm text-redo">{error}</p>;
  if (!d) return <p className="px-6 py-10 text-sm text-graphite">Opening</p>;

  const tiles = [
    { label: "Brands", value: d.totals.brands, tint: "#efeaff", ink: "#5b47b8", to: "/brands" },
    { label: "Videos made", value: d.totals.videos, tint: "#ffe9f1", ink: "#b2386a", to: "/assets" },
    { label: "Images made", value: d.totals.images, tint: "#e3f3ff", ink: "#2b6a9c", to: "/assets" },
    { label: "In progress", value: d.totals.inProgress, tint: "#e2f7ec", ink: "#22744d", to: "/assets", note: d.totals.running ? `${d.totals.running} running now` : "" },
    { label: "Spent this month", value: money(d.totals.spentMonth), tint: "#fff4d6", ink: "#8a6100", to: "/insights", note: `${money(d.totals.spentToday)} today` },
  ];
  const notes = [
    d.attention.setup ? { text: `${d.attention.setup} ${d.attention.setup === 1 ? "brand needs" : "brands need"} setting up`, to: "/brands" } : null,
    d.attention.drafts ? { text: `${d.attention.drafts} ${d.attention.drafts === 1 ? "post waits" : "posts wait"} for approval`, to: "/week" } : null,
    d.attention.failed ? { text: `${d.attention.failed} AI ${d.attention.failed === 1 ? "step" : "steps"} failed this week`, to: "/logs" } : null,
  ].filter((n): n is { text: string; to: string } => Boolean(n));

  return (
    <div className="wash min-h-screen flex-1">
      <div className="mx-auto w-full max-w-6xl px-6 py-10 md:px-10">
        <div className="rise flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[34px] font-semibold tracking-tight">Dashboard</h1>
            <p className="mt-1 text-sm text-graphite">Every brand at a glance.</p>
          </div>
          <Link href="/create" className="btn btn-glow px-5 py-2.5">
            + Make something
          </Link>
        </div>

        <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-5">
          {tiles.map((t, i) => (
            <li key={t.label} className="rise" style={{ animationDelay: `${60 + i * 40}ms` }}>
              <Link href={t.to} className="block rounded-3xl p-5 ring-1 ring-white transition hover:-translate-y-0.5" style={{ background: t.tint }}>
                <p className="text-xs font-medium" style={{ color: t.ink }}>
                  {t.label}
                </p>
                <p className="mt-2 text-[28px] font-semibold tracking-tight tabular-nums">{t.value}</p>
                {t.note && <p className="text-xs text-graphite">{t.note}</p>}
              </Link>
            </li>
          ))}
        </ul>

        {notes.length > 0 && (
          <ul className="rise mt-4 flex flex-wrap gap-2" style={{ animationDelay: "260ms" }}>
            {notes.map((n) => (
              <li key={n.text}>
                <Link href={n.to} className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm shadow-sm ring-1 ring-black/[0.04] hover:ring-[#c77dff]/50">
                  <span className="h-2 w-2 rounded-full bg-[#ff7a9c]" aria-hidden />
                  {n.text}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Panel title="Brands" to="/brands" action="Manage" delay={300} className="lg:col-span-2">
            {d.brands.length === 0 ? (
              <p className="text-sm text-graphite">
                No brands yet.{" "}
                <Link href="/brands?add=1" className="font-medium text-[#5b47b8] hover:underline">
                  Add the first one
                </Link>
                .
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {d.brands.map((b) => (
                  <li key={b.id}>
                    <Link href={`/brands/${b.id}`} className="flex items-center gap-3 rounded-2xl bg-[#faf9fe] p-3 ring-1 ring-black/[0.03] transition hover:bg-[#f4f2fb]">
                      <BrandLogo src={b.logo} name={b.name} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{b.name}</span>
                        <span className="block truncate text-xs text-graphite">
                          {b.videos} videos, {b.images} images, {money(b.spent)} this month
                        </span>
                      </span>
                      {!b.ready && <span className="shrink-0 rounded-full bg-[#fff3d6] px-2 py-0.5 text-[11px] text-[#8a6100]">Needs setup</span>}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/brands?add=1" className="flex h-full min-h-16 items-center justify-center rounded-2xl border border-dashed border-[#d9d2f5] text-sm text-graphite transition hover:border-[#c77dff] hover:text-ink">
                    + Add a brand
                  </Link>
                </li>
              </ul>
            )}
          </Panel>

          <Panel title="This week" to="/week" delay={340}>
            {d.week.length === 0 ? (
              <p className="text-sm text-graphite">Nothing scheduled in the next 7 days.</p>
            ) : (
              <ul className="space-y-3">
                {d.week.map((p) => (
                  <li key={p.id} className="text-sm">
                    <p className="truncate font-medium">{p.title}</p>
                    <p className="text-xs text-graphite">
                      {when(p.at)}
                      {p.brand ? `, ${p.brand}` : ""}
                      {p.platforms.length ? `, ${p.platforms.map((x) => PLATFORM_NAME[x as keyof typeof PLATFORM_NAME] ?? x).join(", ")}` : ""}
                      {p.status === "draft" ? <span className="ml-1.5 rounded-full bg-[#fff3d6] px-1.5 py-0.5 text-[11px] text-[#8a6100]">Draft</span> : ` · ${STATUS[p.status] ?? p.status}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Recent work" to="/assets" delay={380} className="lg:col-span-2">
            {d.recent.length === 0 ? (
              <p className="text-sm text-graphite">
                Nothing made yet.{" "}
                <Link href="/create" className="font-medium text-[#5b47b8] hover:underline">
                  Make the first video or image
                </Link>
                .
              </p>
            ) : (
              <ul className="grid grid-cols-4 gap-3 sm:grid-cols-8">
                {d.recent.map((r) => (
                  <li key={r.id}>
                    <Link href={`/v/${r.id}`} className="group block">
                      <div className="aspect-[9/16] overflow-hidden rounded-xl bg-ink ring-1 ring-black/[0.04]">
                        {r.cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.cover} alt="" className={`h-full w-full transition group-hover:opacity-85 ${r.kind === "image" ? "bg-[#e4e8ee] object-contain" : "object-cover"}`} />
                        ) : (
                          <div className="grid h-full place-items-center px-1 text-center text-[11px] text-haze">No frames yet</div>
                        )}
                      </div>
                      <p className="mt-1.5 truncate text-xs font-medium">{r.title}</p>
                      <p className="truncate text-[11px] text-graphite">{r.brand ?? (r.done ? "Finished" : "In progress")}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Activity" to="/logs" delay={420}>
            {d.activity.length === 0 ? (
              <p className="text-sm text-graphite">Nothing yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {d.activity.map((a) => (
                  <li key={a.id} className="text-sm">
                    {a.project_id ? (
                      <Link href={`/v/${a.project_id}`} className="line-clamp-2 hover:underline">
                        {a.text}
                      </Link>
                    ) : (
                      <p className="line-clamp-2">{a.text}</p>
                    )}
                    <p className="text-xs text-graphite">
                      {ago(a.at)}
                      {a.brand ? `, ${a.brand}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
