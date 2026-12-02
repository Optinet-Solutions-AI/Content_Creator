"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ComingSoon } from "./ComingSoon";
import { money } from "@/lib/models";
import { PLATFORM_NAME, type Activity, type Insights, type Platform } from "@/lib/types";

type Tab = "spend" | "posts" | "activity";

const usd = (n: number) => (n === 0 ? "$0" : n < 0.1 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`);
const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-line bg-sheet p-4">
      <p className="text-xs font-medium text-graphite">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
      {detail && <p className="mt-0.5 text-xs text-graphite">{detail}</p>}
    </div>
  );
}

/** Daily spend as bars: one series, so no legend; hover any day for its exact amount. */
function SpendChart({ daily }: { daily: Insights["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 180;
  const pad = { top: 12, bottom: 22, left: 4, right: 4 };
  const max = Math.max(...daily.map((d) => d.amount));
  const top = max > 0 ? max * 1.1 : 1;
  const slot = (W - pad.left - pad.right) / daily.length;
  const barW = Math.max(2, slot - 2);
  const y = (v: number) => pad.top + (H - pad.top - pad.bottom) * (1 - v / top);
  const base = H - pad.bottom;
  const peak = daily.findIndex((d) => d.amount === max);

  // A bar with its top corners rounded (4px) and a square end on the baseline.
  const bar = (x: number, v: number) => {
    const t = y(v);
    const r = Math.min(4, barW / 2, base - t);
    return `M${x},${base} V${t + r} Q${x},${t} ${x + r},${t} H${x + barW - r} Q${x + barW},${t} ${x + barW},${t + r} V${base} Z`;
  };

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Spend per day for the last 30 days">
        <line x1={pad.left} x2={W - pad.right} y1={base} y2={base} stroke="var(--color-line)" />
        {daily.map((d, i) => {
          const x = pad.left + i * slot + 1;
          return (
            <g key={d.day}>
              {d.amount > 0 && <path d={bar(x, d.amount)} fill="var(--color-brand)" opacity={hover === null || hover === i ? 1 : 0.45} />}
              <rect
                x={pad.left + i * slot}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${shortDay(d.day)}: ${usd(d.amount)}`}
              />
            </g>
          );
        })}
        {[0, 14, 29].map((i) => (
          <text key={i} x={pad.left + i * slot + slot / 2} y={H - 6} textAnchor={i === 0 ? "start" : i === 29 ? "end" : "middle"} fontSize="11" fill="var(--color-graphite)">
            {shortDay(daily[i].day)}
          </text>
        ))}
        {max > 0 && (
          <text x={pad.left + peak * slot + slot / 2} y={y(max) - 4} textAnchor="middle" fontSize="11" fill="var(--color-ink)">
            {usd(max)}
          </text>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-xs whitespace-nowrap text-white"
          style={{ left: `${((pad.left + hover * slot + slot / 2) / W) * 100}%` }}
        >
          {shortDay(daily[hover].day)}: {usd(daily[hover].amount)}
        </div>
      )}
      {max === 0 && <p className="absolute inset-0 grid place-items-center text-sm text-graphite">Nothing spent in the last 30 days.</p>}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-sheet">
      <table className="w-full text-sm">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`px-3 py-2 text-xs font-medium text-graphite ${i ? "text-right" : "text-left"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={head.length} className="border-t border-line px-3 py-3 text-graphite">
                Nothing yet.
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className={`border-t border-line px-3 py-2 ${j ? "text-right tabular-nums" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function InsightsView() {
  const [tab, setTab] = useState<Tab>("spend");
  const [data, setData] = useState<Insights | null>(null);
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Insights>("/api/insights").then(setData, (e) => setError(e.message));
    api<Activity[]>("/api/activity").then(setActivity, () => setActivity([]));
  }, []);

  const tabs: [Tab, string][] = [
    ["spend", "Spend"],
    ["posts", "Posts"],
    ["activity", "Activity"],
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-6">
      <h1 className="text-2xl font-bold tracking-tight">Insights</h1>
      <div className="mt-4 flex gap-1 border-b border-line" role="tablist">
        {tabs.map(([t, label]) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-brand text-brand" : "border-transparent text-graphite hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="mt-4 rounded-md border border-redo/30 bg-redo/10 px-3 py-2 text-sm text-redo">{error}</p>}
      {!data && !error && <p className="mt-6 text-sm text-graphite">Loading</p>}

      {data && tab === "spend" && (
        <div className="mt-5 space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <Tile label="Spent in the last 30 days" value={usd(data.spent30)} />
            <Tile label="Spent in total" value={usd(data.spentAll)} />
            <Tile label="Videos finished" value={`${data.videos.finished} of ${data.videos.started}`} detail="started" />
          </div>
          <section className="rounded-lg border border-line bg-sheet p-4">
            <h2 className="text-sm font-bold">Spend per day, last 30 days</h2>
            <div className="mt-3">
              <SpendChart daily={data.daily} />
            </div>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-xs font-medium text-graphite">Show as a table</summary>
              <div className="mt-2">
                <Table head={["Day", "Spent"]} rows={data.daily.filter((d) => d.amount > 0).map((d) => [shortDay(d.day), usd(d.amount)])} />
              </div>
            </details>
          </section>
          <div className="grid gap-5 md:grid-cols-2">
            <section>
              <h2 className="mb-2 text-sm font-bold">By step</h2>
              <Table head={["Step", "Times", "Spent"]} rows={data.byStep.map((r) => [r.step, r.count, usd(r.amount)])} />
            </section>
            <section>
              <h2 className="mb-2 text-sm font-bold">By model</h2>
              <Table head={["Model", "Times", "Spent"]} rows={data.byModel.map((r) => [r.model, r.count, usd(r.amount)])} />
            </section>
          </div>
          <p className="text-xs text-graphite">Worked out from each maker&apos;s list price ({money(0.084)} a second for Kling 3.0 at 720p, for example). Their invoices are the exact figure. Captions and quality checks cost under a cent each and are not counted.</p>
        </div>
      )}

      {data && tab === "posts" && (
        <div className="mt-5 space-y-6">
          <div className="grid gap-3 sm:grid-cols-4">
            <Tile label="Going out in the next 7 days" value={String(data.posts.nextWeek)} />
            <Tile label="Waiting for approval" value={String(data.posts.draft)} />
            <Tile label="Posted" value={String(data.posts.posted)} />
            <Tile label="Skipped" value={String(data.posts.skipped)} />
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <section>
              <h2 className="mb-2 text-sm font-bold">By platform</h2>
              <Table head={["Platform", "Posts"]} rows={data.byPlatform.map((r) => [PLATFORM_NAME[r.platform as Platform] ?? r.platform, r.posts])} />
            </section>
            <section>
              <h2 className="mb-2 text-sm font-bold">By campaign</h2>
              <Table head={["Campaign", "Posts", "Posted"]} rows={data.byCampaign.map((r) => [r.name, r.posts, r.posted])} />
            </section>
          </div>
          <p className="rounded-md bg-table px-3 py-2 text-sm text-graphite">
            <span className="mr-2"><ComingSoon /></span>Views, likes and reach for each post, once your Instagram, Facebook, TikTok and LinkedIn accounts are connected.
          </p>
        </div>
      )}

      {tab === "activity" && (
        <div className="mt-5">
          {activity === null ? (
            <p className="text-sm text-graphite">Loading</p>
          ) : activity.length === 0 ? (
            <p className="text-sm text-graphite">Nothing recorded yet. Starting a video, adding posts and approving them all show up here.</p>
          ) : (
            <ol className="divide-y divide-line rounded-lg border border-line bg-sheet">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-4 px-4 py-2.5 text-sm">
                  <span className="w-40 shrink-0 text-xs text-graphite">
                    {new Date(a.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span>{a.text}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
