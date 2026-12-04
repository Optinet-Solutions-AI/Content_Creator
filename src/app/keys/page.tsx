"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { SOURCES, type SourceInfo, type SourceView } from "@/lib/sources";

type Added = SourceView & { readable: boolean };
interface Data {
  sources: Added[];
  server: Record<string, boolean>;
}

const MAKES: Record<string, string> = { video: "Video", image: "Images", text: "Text" };

/** The form for adding or replacing one key. */
function KeyForm({ info, onSaved, onCancel }: { info: SourceInfo; onSaved: () => void; onCancel: () => void }) {
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [base, setBase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = `k-${info.type}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/integrations", { json: { provider: info.type, key, name, base_url: base } });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-3 space-y-3 rounded-md border border-line bg-table/40 p-3">
      {info.multiple && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={`${id}-name`}>
              Name
            </label>
            <input id={`${id}-name`} className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`${id}-base`}>
              API address
            </label>
            <input id={`${id}-base`} className="field" inputMode="url" value={base} onChange={(e) => setBase(e.target.value)} />
            <p className="mt-1 text-xs text-graphite">The part before /contents/generations/tasks.</p>
          </div>
        </div>
      )}
      <div>
        <label className="label" htmlFor={`${id}-key`}>
          API key
        </label>
        <input id={`${id}-key`} type="password" autoComplete="off" spellCheck={false} className="field font-mono" value={key} onChange={(e) => setKey(e.target.value)} />
        <p className="mt-1 text-xs text-graphite">
          Stored encrypted. Only the last 4 characters are ever shown again.
          {info.keyUrl && (
            <>
              {" "}
              Get one at{" "}
              <a href={info.keyUrl} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
                {new URL(info.keyUrl).hostname}
              </a>
              .
            </>
          )}
        </p>
      </div>
      {!info.multiple && info.defaultBase && (
        <details>
          <summary className="cursor-pointer text-xs font-medium text-graphite">Different API address</summary>
          <div className="mt-2">
            <label className="label" htmlFor={`${id}-base`}>
              API address
            </label>
            <input id={`${id}-base`} className="field" inputMode="url" value={base} onChange={(e) => setBase(e.target.value)} />
            <p className="mt-1 text-xs text-graphite">Leave empty for {info.defaultBase}</p>
          </div>
        </details>
      )}
      {error && <p className="text-sm text-redo">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-go" disabled={busy || key.trim().length < 8}>
          {busy ? "Saving" : "Save key"}
        </button>
        <button type="button" className="btn btn-plain" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Add, check and remove the API keys for each AI service. A key added here is used instead of the server's. */
export default function KeysPage() {
  const [data, setData] = useState<Data | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, { ok: boolean | null; message: string } | "testing">>({});
  const [error, setError] = useState("");

  const load = () => api<Data>("/api/integrations").then(setData, (e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function remove(id: string) {
    setError("");
    try {
      await api(`/api/integrations/${id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function test(id: string) {
    setTests((t) => ({ ...t, [id]: "testing" }));
    try {
      const r = await api<{ ok: boolean | null; message: string }>(`/api/integrations/${id}`, { method: "POST" });
      setTests((t) => ({ ...t, [id]: r }));
    } catch (err) {
      setTests((t) => ({ ...t, [id]: { ok: false, message: (err as Error).message } }));
    }
  }

  const saved = () => {
    setEditing(null);
    load();
  };

  const row = (info: SourceInfo, added?: Added) => {
    const onServer = Boolean(data?.server[info.type]);
    const t = added ? tests[added.id] : undefined;
    const formKey = added?.id ?? info.type;
    return (
      <li key={added?.id ?? info.type} className="px-4 py-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {added?.name || info.name}
              <span className="ml-2 text-xs font-normal text-graphite">{info.makes.map((m) => MAKES[m]).join(", ")}</span>
            </p>
            <p className="text-sm text-graphite">{info.help}</p>
            {added?.base_url && <p className="mt-0.5 truncate text-xs text-graphite">{added.base_url}</p>}
          </div>
          <div className="text-right text-sm">
            {added ? (
              added.readable ? (
                <span className="font-semibold text-ok">Key ending {added.key_hint}</span>
              ) : (
                <span className="font-semibold text-redo">Unreadable, add it again</span>
              )
            ) : onServer ? (
              <span className="font-semibold text-ok">Set on the server</span>
            ) : (
              <span className="text-graphite">No key</span>
            )}
            <span className="mt-1 flex justify-end gap-3 text-xs font-medium">
              {added && (
                <button className="text-brand hover:underline" onClick={() => test(added.id)}>
                  {t === "testing" ? "Checking" : "Check"}
                </button>
              )}
              {!info.multiple && (
                <button className="text-brand hover:underline" onClick={() => setEditing(editing === formKey ? null : formKey)}>
                  {added || onServer ? "Replace" : "Add key"}
                </button>
              )}
              {added && (
                <button className="text-graphite hover:text-redo" onClick={() => remove(added.id)}>
                  Remove
                </button>
              )}
            </span>
          </div>
        </div>
        {t && t !== "testing" && <p className={`mt-2 text-sm ${t.ok ? "text-ok" : t.ok === null ? "text-graphite" : "text-redo"}`}>{t.message}</p>}
        {added && !info.multiple && onServer && <p className="mt-1 text-xs text-graphite">Used instead of the key in the server settings. Remove it to go back to that one.</p>}
        {editing === formKey && <KeyForm info={info} onSaved={saved} onCancel={() => setEditing(null)} />}
      </li>
    );
  };

  const other = SOURCES.find((s) => s.multiple)!;
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8">
      <h1 className="text-2xl font-bold tracking-tight">API keys</h1>
      <p className="mt-1 max-w-2xl text-sm text-graphite">
        Each AI service is paid directly, with its own key. Add a key here and it is used straight away; the models it unlocks show on{" "}
        <Link href="/models" className="font-medium text-brand hover:underline">
          Models
        </Link>
        , where you can also add more models from these services.
      </p>
      {error && <p className="mt-4 text-sm text-redo">{error}</p>}
      {!data && !error && <p className="mt-6 text-sm text-graphite">Loading keys</p>}

      {data && (
        <>
          <ul className="mt-6 divide-y divide-line rounded-lg border border-line bg-sheet">
            {SOURCES.filter((s) => !s.multiple).map((info) => row(info, data.sources.find((s) => s.provider === info.type)))}
          </ul>

          <h2 className="mt-8 text-base font-bold">Other services</h2>
          <p className="mt-1 max-w-2xl text-sm text-graphite">{other.help}</p>
          {data.sources.some((s) => s.provider === other.type) && (
            <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-sheet">
              {data.sources
                .filter((s) => s.provider === other.type)
                .map((s) => row(other, s))}
            </ul>
          )}
          {editing === "new-other" ? (
            <KeyForm info={other} onSaved={saved} onCancel={() => setEditing(null)} />
          ) : (
            <button className="btn btn-plain mt-3" onClick={() => setEditing("new-other")}>
              Add a service
            </button>
          )}
        </>
      )}
    </div>
  );
}
