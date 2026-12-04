"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { modelReady, resolutionsOf, type ImageModel, type Resolution, type VideoModel } from "@/lib/models";
import { sourceInfo } from "@/lib/sources";
import type { Connections } from "@/lib/types";

const RESOLUTIONS: Resolution[] = ["480p", "720p", "1080p"];
const VIDEO_VIA = ["kling", "byteplus", "sand", "fal"];
const IMAGE_VIA = ["gemini", "openai", "fal"];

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


interface Draft {
  model_id?: string;
  kind: "video" | "image";
  via: string;
  name: string;
  maker: string;
  api_model: string;
  rates: Record<string, string>;
  rate: string;
  min_seconds: string;
  max_seconds: string;
  note: string;
  hidden: boolean;
}

function draftOf(m: VideoModel | ImageModel, kind: "video" | "image"): Draft {
  const v = kind === "video" ? (m as VideoModel) : null;
  return {
    model_id: m.id,
    kind,
    via: v?.via === "ark" ? (v.source ?? "") : m.via,
    name: m.name,
    maker: m.maker,
    api_model: m.apiModel,
    rates: Object.fromEntries(RESOLUTIONS.map((r) => [r, v?.rates[r] !== undefined ? String(v.rates[r]) : ""])),
    rate: kind === "image" ? String((m as ImageModel).rate) : "",
    min_seconds: v ? String(v.minSeconds) : "",
    max_seconds: v ? String(v.maxSeconds) : "",
    note: m.note,
    hidden: Boolean(m.hidden),
  };
}

const blank = (kind: "video" | "image"): Draft => ({
  kind,
  via: kind === "video" ? "fal" : "fal",
  name: "",
  maker: "",
  api_model: "",
  rates: { "480p": "", "720p": "", "1080p": "" },
  rate: "",
  min_seconds: "5",
  max_seconds: "10",
  note: "",
  hidden: false,
});

/** Edit a model, or add one. Built-in models keep where they run; only added ones can change it. */
function ModelForm({
  draft,
  builtIn,
  others,
  onDone,
  onCancel,
}: {
  draft: Draft;
  builtIn: boolean;
  others: { id: string; name: string }[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const id = d.model_id ?? `new-${d.kind}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/models", {
        method: "PUT",
        json: {
          ...d,
          rates: Object.fromEntries(Object.entries(d.rates).filter(([, v]) => v.trim() !== "")),
        },
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const via = d.kind === "video" ? VIDEO_VIA : IMAGE_VIA;
  return (
    <form onSubmit={save} className="space-y-3 rounded-md border border-line bg-table/40 p-4">
      {!builtIn && !d.model_id && (
        <fieldset>
          <legend className="label">Makes</legend>
          <div className="flex gap-2">
            {(["video", "image"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={d.kind === k}
                onClick={() => set({ kind: k, via: "fal" })}
                className={`rounded-full border px-3 py-1 text-sm font-medium ${d.kind === k ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite"}`}
              >
                {k === "video" ? "Video clips" : "Images and frames"}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-name`}>
            Name
          </label>
          <input id={`${id}-name`} className="field" value={d.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        {!builtIn && (
          <div>
            <label className="label" htmlFor={`${id}-via`}>
              Runs on
            </label>
            <select id={`${id}-via`} className="field" value={d.via} onChange={(e) => set({ via: e.target.value })}>
              {via.map((v) => (
                <option key={v} value={v}>
                  {sourceInfo(v)?.name ?? v}
                </option>
              ))}
              {d.kind === "video" &&
                others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </select>
            <p className="mt-1 text-xs text-graphite">
              Its key goes on{" "}
              <Link href="/keys" className="font-medium text-brand hover:underline">
                API keys
              </Link>
              .
            </p>
          </div>
        )}
        <div>
          <label className="label" htmlFor={`${id}-api`}>
            API model name
          </label>
          <input id={`${id}-api`} className="field font-mono text-sm" value={d.api_model} onChange={(e) => set({ api_model: e.target.value })} />
          <p className="mt-1 text-xs text-graphite">
            {d.via === "fal" ? "As on its fal.ai page, such as fal-ai/kling-video/v2.1/standard/image-to-video" : "Exactly as the service's docs give it."}
          </p>
        </div>
        {!builtIn && (
          <div>
            <label className="label" htmlFor={`${id}-maker`}>
              Made by
            </label>
            <input id={`${id}-maker`} className="field" value={d.maker} onChange={(e) => set({ maker: e.target.value })} />
          </div>
        )}
      </div>

      {d.kind === "video" ? (
        <div className="grid gap-3 sm:grid-cols-5">
          {RESOLUTIONS.map((r) => (
            <div key={r}>
              <label className="label" htmlFor={`${id}-${r}`}>
                {r}, $ a second
              </label>
              <input
                id={`${id}-${r}`}
                className="field"
                inputMode="decimal"
                value={d.rates[r] ?? ""}
                onChange={(e) => set({ rates: { ...d.rates, [r]: e.target.value } })}
              />
            </div>
          ))}
          <div>
            <label className="label" htmlFor={`${id}-min`}>
              Shortest, s
            </label>
            <input id={`${id}-min`} className="field" inputMode="numeric" value={d.min_seconds} onChange={(e) => set({ min_seconds: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor={`${id}-max`}>
              Longest, s
            </label>
            <input id={`${id}-max`} className="field" inputMode="numeric" value={d.max_seconds} onChange={(e) => set({ max_seconds: e.target.value })} />
          </div>
          <p className="text-xs text-graphite sm:col-span-5">Leave a resolution empty if the model does not offer it. 0 means free.</p>
        </div>
      ) : (
        <div className="max-w-48">
          <label className="label" htmlFor={`${id}-rate`}>
            $ an image
          </label>
          <input id={`${id}-rate`} className="field" inputMode="decimal" value={d.rate} onChange={(e) => set({ rate: e.target.value })} />
        </div>
      )}

      <div>
        <label className="label" htmlFor={`${id}-note`}>
          Note
        </label>
        <input id={`${id}-note`} className="field" value={d.note} onChange={(e) => set({ note: e.target.value })} />
        <p className="mt-1 text-xs text-graphite">Shown under the model when picking one.</p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={d.hidden} onChange={(e) => set({ hidden: e.target.checked })} />
        Hide from the model pickers
      </label>
      {error && <p className="text-sm text-redo">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-go" disabled={busy}>
          {busy ? "Saving" : d.model_id ? "Save" : "Add model"}
        </button>
        <button type="button" className="btn btn-plain" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function Models() {
  const [conn, setConn] = useState<Connections | null>(null);
  const [others, setOthers] = useState<{ id: string; name: string }[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = () => api<Connections>("/api/connections").then(setConn, (e) => setError(e.message));
  useEffect(() => {
    load();
    api<{ sources: { id: string; provider: string; name: string }[] }>("/api/integrations").then(
      (d) => setOthers(d.sources.filter((s) => s.provider === "ark").map((s) => ({ id: s.id, name: s.name }))),
      () => {},
    );
  }, []);

  async function reset(id: string) {
    setError("");
    try {
      await api(`/api/models/${id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const done = () => {
    setEditing(null);
    load();
  };
  const sources = conn?.sources ?? {};
  const where = (m: VideoModel | ImageModel) =>
    m.via === "ark" ? (others.find((o) => o.id === (m as VideoModel).source)?.name ?? "An added service") : (sourceInfo(m.via)?.name ?? "Built in");
  const status = (m: VideoModel | ImageModel) =>
    m.via === "mac-mini" ? <State on={false} text="Not set up yet" /> : m.via === "animatic" || m.via === "placeholder" ? <State on text="Ready" /> : <State on={modelReady(m, sources)} />;

  function actions(m: VideoModel | ImageModel) {
    if (m.via === "animatic" || m.via === "placeholder" || m.via === "mac-mini") return null;
    return (
      <span className="flex flex-wrap gap-3 text-xs font-medium">
        <button className="text-brand hover:underline" onClick={() => setEditing(editing === m.id ? null : m.id)}>
          Edit
        </button>
        {(m.custom || m.edited) && (
          <button className="text-graphite hover:text-redo" onClick={() => reset(m.id)}>
            {m.custom ? "Remove" : "Undo edits"}
          </button>
        )}
      </span>
    );
  }

  const cell = "border-t border-line px-3 py-2.5 align-top";
  const tag = (m: VideoModel | ImageModel) => (
    <>
      {m.custom && <span className="ml-2 rounded-sm bg-brand/10 px-1.5 py-px text-xs font-medium text-brand">Added</span>}
      {m.edited && <span className="ml-2 rounded-sm bg-film/25 px-1.5 py-px text-xs font-medium">Edited</span>}
      {m.hidden && <span className="ml-2 rounded-sm bg-table px-1.5 py-px text-xs font-medium text-graphite">Hidden</span>}
    </>
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Models</h1>
          <p className="mt-1 max-w-2xl text-sm text-graphite">
            Edit a model&apos;s price, name or API name, hide the ones you don&apos;t use, or add any model from a connected service. Keys are on{" "}
            <Link href="/keys" className="font-medium text-brand hover:underline">
              API keys
            </Link>
            .
          </p>
        </div>
        {editing !== "new" && (
          <button className="btn btn-go" onClick={() => setEditing("new")}>
            Add a model
          </button>
        )}
      </div>
      {error && <p className="mt-4 text-sm text-redo">{error}</p>}

      {editing === "new" && (
        <div className="mt-5">
          <ModelForm draft={blank("video")} builtIn={false} others={others} onDone={done} onCancel={() => setEditing(null)} />
        </div>
      )}

      <KlingLeft />

      <h2 className="mt-8 text-base font-bold">Video</h2>
      <div className="mt-2 overflow-x-auto rounded-md border border-line bg-sheet">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-graphite">
            <tr>
              <th className="px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 font-medium">Price per second</th>
              <th className="px-3 py-2 font-medium">Clip length</th>
              <th className="px-3 py-2 font-medium">Runs on</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {conn?.models.video.map((m) => (
              <FragmentRow key={m.id} open={editing === m.id} cols={5}>
                <tr className={m.hidden ? "opacity-60" : ""}>
                  <td className={cell}>
                    <span className="font-semibold">{m.name}</span>
                    {tag(m)}
                    <span className="block text-xs text-graphite">{m.note}</span>
                    <span className="mt-1 block">{actions(m)}</span>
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
                  <td className={cell}>{where(m)}</td>
                  <td className={cell}>{status(m)}</td>
                </tr>
                {editing === m.id && <ModelForm draft={draftOf(m, "video")} builtIn={!m.custom} others={others} onDone={done} onCancel={() => setEditing(null)} />}
              </FragmentRow>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-base font-bold">Images and frames</h2>
      <div className="mt-2 overflow-x-auto rounded-md border border-line bg-sheet">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-graphite">
            <tr>
              <th className="px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 font-medium">Price per image</th>
              <th className="px-3 py-2 font-medium">Runs on</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {conn?.models.image.map((m) => (
              <FragmentRow key={m.id} open={editing === m.id} cols={4}>
                <tr className={m.hidden ? "opacity-60" : ""}>
                  <td className={cell}>
                    <span className="font-semibold">{m.name}</span>
                    {tag(m)}
                    <span className="block text-xs text-graphite">{m.note}</span>
                    <span className="mt-1 block">{actions(m)}</span>
                  </td>
                  <td className={cell}>{m.rate ? `$${m.rate.toFixed(3)}` : "free"}</td>
                  <td className={cell}>{where(m)}</td>
                  <td className={cell}>{status(m)}</td>
                </tr>
                {editing === m.id && <ModelForm draft={draftOf(m, "image")} builtIn={!m.custom} others={others} onDone={done} onCancel={() => setEditing(null)} />}
              </FragmentRow>
            ))}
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

/** A table row, plus the edit form in a full-width row under it when open. */
function FragmentRow({ children, open, cols }: { children: React.ReactNode[] | React.ReactNode; open: boolean; cols: number }) {
  const [row, form] = Array.isArray(children) ? children : [children, null];
  return (
    <>
      {row}
      {open && form && (
        <tr>
          <td colSpan={cols} className="border-t border-line p-3">
            {form}
          </td>
        </tr>
      )}
    </>
  );
}
