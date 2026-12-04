import { decryptKey, sourceBase } from "@/lib/account";
import { logActivity } from "@/lib/activity";
import { NotFound, route } from "@/lib/http";
import type { Store } from "@/lib/store";
import type { Integration } from "@/lib/sources";

async function own(store: Store, owner: string, id: string): Promise<Integration> {
  const s = await store.get<Integration>("integrations", id);
  if (!s || s.owner !== owner) throw new NotFound("That key");
  return s;
}

export const DELETE = route<{ id: string }>(async ({ store, owner, params }) => {
  const s = await own(store, owner, params.id);
  await store.remove("integrations", s.id);
  await logActivity(store, owner, "settings", `Removed the API key for ${s.name}`);
  return { ok: true };
});

/** Check a key with a free call to the service. */
export const POST = route<{ id: string }>(async ({ store, owner, params }) => {
  const s = await own(store, owner, params.id);
  let key: string;
  try {
    key = decryptKey(s.key_enc);
  } catch {
    return { ok: false, message: "This key can no longer be read (the server's encryption setting changed). Remove it and add it again." };
  }
  const tries: Record<string, () => Promise<Response>> = {
    openai: () => fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${key}` } }),
    gemini: () => fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`),
    kling: () => {
      const now = Date.now();
      return fetch(`${s.base_url || sourceBase("kling")}/account/costs?start_time=${now - 86400000}&end_time=${now}`, { headers: { Authorization: `Bearer ${key}` } });
    },
  };
  const run = tries[s.provider];
  if (!run) return { ok: null, message: "This service has no free check. The key is tried the first time something is made with it." };
  const res = await run().catch((e: Error) => e);
  if (res instanceof Error) return { ok: false, message: `Could not reach the service: ${res.message}` };
  if (res.status === 401 || res.status === 403) return { ok: false, message: `The service refused the key (${res.status}).` };
  if (!res.ok) return { ok: false, message: `The service answered ${res.status}: ${(await res.text()).slice(0, 200)}` };
  return { ok: true, message: "The key works." };
});
