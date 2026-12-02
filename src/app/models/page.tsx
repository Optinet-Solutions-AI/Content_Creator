"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { IMAGE_MODELS, VIDEO_MODELS, resolutionsOf } from "@/lib/models";
import type { Connections } from "@/lib/types";

const KEY: Record<string, { env: string; where: string; on: (c: Connections) => boolean }> = {
  kling: { env: "KLING_API_KEY", where: "kling.ai developer console", on: (c) => c.kling },
  byteplus: { env: "ARK_API_KEY", where: "BytePlus ModelArk console", on: (c) => c.byteplus },
  sand: { env: "SAND_API_KEY", where: "platform.sand.ai", on: (c) => c.sand },
  gemini: { env: "GEMINI_API_KEY", where: "Google AI Studio", on: (c) => c.gemini },
  openai: { env: "OPENAI_API_KEY", where: "OpenAI platform", on: (c) => c.openai },
};

function State({ on, text }: { on: boolean; text?: string }) {
  return <span className={`text-sm font-semibold ${on ? "text-ok" : "text-graphite"}`}>{text ?? (on ? "Connected" : "No key yet")}</span>;
}

type KlingBalance = {
  connected: boolean;
  balance?: { amount: number; currency: string; asOf: number } | null;
  packs?: { name: string; remaining: number; total: number; expires: number }[];
};

function money(amount: number, currency: string) {
  return currency === "USD" ? `${amount.toFixed(2)}` : `${amount.toFixed(2)} ${currency}`;
}

/** What is left on the Kling account, read from Kling itself. */
function KlingLeft() {
  const [data, setData] = useState<KlingBalance | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<KlingBalance>("/api/balance/kling").then(setData, (e) => setError((e as Error).message));
  }, []);
  if (data && !data.connected) return null;
  const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div className="mt-4 rounded-md border border-line bg-sheet px-4 py-3 text-sm">
      <p className="font-semibold">Kling balance</p>
      {error ? (
        <p className="mt-1 text-redo">{error}</p>
      ) : !data ? (
        <p className="mt-1 text-graphite">Asking Kling</p>
      ) : (
        <>
          {data.balance ? (
            <p className="mt-1">
              <span className="text-xl font-bold">{money(data.balance.amount, data.balance.currency)}</span>
              <span className="ml-2 text-xs text-graphite">left after the last clip, {when(data.balance.asOf)}</span>
            </p>
          ) : (
            !data.packs?.length && (
              <p className="mt-1 text-graphite">
                No Kling charges in the last 90 days, so Kling has not reported a balance yet. It shows here after the first clip. Until then, check it in the
                kling.ai developer console.
              </p>
            )
          )}
          {data.packs?.map((p) => (
            <p key={p.name} className="mt-1">
              <span className="font-semibold">{p.name}:</span> {p.remaining} of {p.total} left
              <span className="ml-2 text-xs text-graphite">until {new Date(p.expires).toLocaleDateString()}, can lag up to 12 hours</span>
            </p>
          ))}
        </>
      )}
    </div>
  );
}

export default function Models() {
  const [conn, setConn] = useState<Connections | null>(null);
  useEffect(() => {
    api<Connections>("/api/connections").then(setConn, () => {});
  }, []);

  const cell = "border-t border-line px-3 py-2.5 align-top";
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Models</h1>
      <p className="mt-1 max-w-2xl text-sm text-graphite">
        Each maker is paid directly, with its own key. Keys live in the server&apos;s <code>.env.local</code> file, never in the browser. Prices are list prices for
        vertical 9:16 video, read on 30 November 2026.
      </p>

      <KlingLeft />

      <h2 className="mt-8 text-base font-bold">Video</h2>
      <div className="mt-2 overflow-x-auto rounded-md border border-line bg-sheet">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-graphite">
            <tr>
              <th className="px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 font-medium">Price per second</th>
              <th className="px-3 py-2 font-medium">Clip length</th>
              <th className="px-3 py-2 font-medium">Key</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {VIDEO_MODELS.map((m) => {
              const key = KEY[m.via];
              return (
                <tr key={m.id}>
                  <td className={cell}>
                    <span className="font-semibold">{m.name}</span>
                    <span className="block text-xs text-graphite">{m.note}</span>
                  </td>
                  <td className={cell}>
                    {resolutionsOf(m).map((r) => (
                      <span key={r} className="block whitespace-nowrap">
                        {r}: {m.rates[r] ? `$${m.rates[r]!.toFixed(3)}` : "free"}
                      </span>
                    ))}
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {m.minSeconds} to {m.maxSeconds}s
                  </td>
                  <td className={cell}>
                    {key ? (
                      <>
                        <code className="text-xs">{key.env}</code>
                        <span className="block text-xs text-graphite">from {key.where}</span>
                      </>
                    ) : (
                      <span className="text-xs text-graphite">None needed</span>
                    )}
                  </td>
                  <td className={cell}>
                    {key ? <State on={Boolean(conn && key.on(conn))} /> : m.via === "mac-mini" ? <State on={false} text="Not set up yet" /> : <State on text="Ready" />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-base font-bold">Frames</h2>
      <div className="mt-2 overflow-x-auto rounded-md border border-line bg-sheet">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-graphite">
            <tr>
              <th className="px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 font-medium">Price per frame</th>
              <th className="px-3 py-2 font-medium">Key</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {IMAGE_MODELS.map((m) => {
              const key = KEY[m.via];
              return (
                <tr key={m.id}>
                  <td className={cell}>
                    <span className="font-semibold">{m.name}</span>
                    <span className="block text-xs text-graphite">{m.note}</span>
                  </td>
                  <td className={cell}>{m.rate ? `$${m.rate.toFixed(3)}` : "free"}</td>
                  <td className={cell}>{key ? <code className="text-xs">{key.env}</code> : <span className="text-xs text-graphite">None needed</span>}</td>
                  <td className={cell}>{key ? <State on={Boolean(conn && key.on(conn))} /> : <State on text="Ready" />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-base font-bold">Reading a video</h2>
      <p className="mt-1 max-w-2xl text-sm text-graphite">
        Breaking a reference video into shots costs about $0.03 a video. With a Google key the model watches the video itself. With only an OpenAI key it
        reads two stills per second, which can miss very fast cuts. With neither, the shot list is a plain even split.
      </p>

      <h2 className="mt-8 text-base font-bold">Storage</h2>
      <p className="mt-1 max-w-2xl text-sm text-graphite">
        {conn?.storage === "supabase"
          ? "Connected to Supabase. Videos and frames are saved to your project."
          : "Running on local files in the .data folder, with no sign-in. Add the Supabase keys to .env.local to switch to your database."}
      </p>
    </div>
  );
}
