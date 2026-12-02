"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PLATFORM_NAME, type Connections, type SocialAccountView } from "@/lib/types";
import { ComingSoon } from "./ComingSoon";

/** Facebook Pages and Instagram accounts connected through Facebook sign-in. Several per business is fine. */
export default function ConnectedAccounts() {
  const params = useSearchParams();
  const [accounts, setAccounts] = useState<SocialAccountView[] | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const [error, setError] = useState(params.get("connect_error") ?? "");
  const connected = params.get("connected");

  const load = useCallback(async () => {
    try {
      setAccounts(await api<SocialAccountView[]>("/api/social/accounts"));
    } catch (e) {
      setError((e as Error).message);
      setAccounts([]);
    }
  }, []);

  // Data arrives from the server after the first paint.
  useEffect(() => {
    Promise.resolve().then(load);
    api<Connections>("/api/connections").then(
      (c) => setReady(c.meta),
      () => setReady(false),
    );
  }, [load]);

  const fb = accounts?.filter((a) => a.platform === "facebook") ?? [];
  const ig = accounts?.filter((a) => a.platform === "instagram") ?? [];

  const row = (a: SocialAccountView) => (
    <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
      {a.picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.picture} alt="" className="h-8 w-8 rounded-full object-cover ring-1 ring-line" />
      ) : (
        <span className="grid h-8 w-8 place-items-center rounded-full bg-table text-xs font-bold">{(a.username || a.name)[0]?.toUpperCase()}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{a.username ? `@${a.username}` : a.name}</p>
        <p className="text-xs text-graphite">
          {PLATFORM_NAME[a.platform]}
          {a.platform === "instagram" && a.name && a.username ? `, ${a.name}` : ""}, connected {new Date(a.connected_at).toLocaleDateString()}
          {a.status === "expired" ? ", needs connecting again" : ""}
        </p>
      </div>
      <button
        className="text-xs font-medium text-graphite underline hover:text-redo"
        onClick={async () => {
          if (!window.confirm(`Disconnect ${a.username ? "@" + a.username : a.name}? Nothing will be posted to it until it is connected again.`)) return;
          try {
            await api(`/api/social/accounts/${a.id}`, { method: "DELETE" });
            load();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Disconnect
      </button>
    </li>
  );

  return (
    <section id="accounts" className="mt-5 scroll-mt-4 rounded-lg border border-line bg-sheet p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Connected accounts</h2>
          <p className="mt-0.5 max-w-md text-xs text-graphite">
            Sign in with Facebook and tick the Pages to use. Each Page, and the Instagram account linked to it, is connected. Do it again to add Pages from another
            Facebook login.
          </p>
        </div>
        {ready ? (
          <a href="/api/social/meta/start" className="btn btn-go">
            {accounts?.length ? "Connect more" : "Connect Facebook and Instagram"}
          </a>
        ) : (
          <button className="btn btn-plain" disabled title="Needs the Meta app keys on the server">
            Connect Facebook and Instagram
          </button>
        )}
      </div>

      {ready === false && (
        <p className="mt-3 rounded-md bg-film/20 px-3 py-2 text-sm">
          Not set up yet. Connecting needs a Meta app: add META_APP_ID and META_APP_SECRET to the server, then this button works.
        </p>
      )}
      {connected && !error && <p className="mt-3 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok">Connected {connected} accounts.</p>}
      {error && <p className="mt-3 rounded-md border border-redo/30 bg-redo/10 px-3 py-2 text-sm text-redo">{error}</p>}

      {accounts && accounts.length > 0 && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <p className="label">Facebook Pages</p>
            <ul className="divide-y divide-line rounded-md border border-line">{fb.length ? fb.map(row) : <li className="px-3 py-2.5 text-sm text-graphite">None</li>}</ul>
          </div>
          <div>
            <p className="label">Instagram</p>
            <ul className="divide-y divide-line rounded-md border border-line">
              {ig.length ? ig.map(row) : <li className="px-3 py-2.5 text-sm text-graphite">None. Link an Instagram professional account to one of your Pages, then connect again.</li>}
            </ul>
          </div>
        </div>
      )}
      {accounts?.length === 0 && ready && <p className="mt-3 text-sm text-graphite">No accounts connected yet.</p>}

      <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-graphite">
        TikTok and LinkedIn <ComingSoon /> Posting to connected accounts is the next step; for now they are linked and ready.
      </p>
    </section>
  );
}
