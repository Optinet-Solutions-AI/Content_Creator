import { encryptKey, keyReadable } from "@/lib/account";
import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import { SOURCES, sourceInfo, type Integration, type SourceView } from "@/lib/sources";

const view = (s: Integration): SourceView & { readable: boolean } => ({
  id: s.id,
  provider: s.provider,
  name: s.name,
  base_url: s.base_url,
  key_hint: s.key_hint,
  created_at: s.created_at,
  readable: keyReadable(s),
});

/** The keys added in the app (never the keys themselves), and which sources have a key in the server settings. */
export const GET = route(async ({ store, owner }) => {
  const added = await store.list<Integration>("integrations", { owner }, "created_at");
  const server: Record<string, boolean> = {};
  for (const s of SOURCES) server[s.type] = Boolean(s.env && process.env[s.env]);
  return { sources: added.map(view), server };
});

/** Add a key. For a built-in source it replaces the one added before. */
export const POST = route(async ({ store, owner, req }) => {
  const body = (await req.json()) as { provider?: string; key?: string; name?: string; base_url?: string };
  const info = sourceInfo(body.provider ?? "");
  if (!info) throw new Error("Pick which service the key is for.");
  const key = (body.key ?? "").trim();
  if (key.length < 8) throw new Error("Paste the whole API key.");
  let base = (body.base_url ?? "").trim().replace(/\/+$/, "");
  if (base && !/^https:\/\/[^\s/]+/.test(base)) throw new Error("The address must start with https://");
  if (info.multiple && !base) throw new Error("Add the service's API address, such as https://api.example.com/api/v3");
  if (!info.multiple && base === info.defaultBase) base = "";
  const name = (body.name ?? "").trim().slice(0, 60) || info.name;

  if (!info.multiple) {
    for (const old of await store.list<Integration>("integrations", { owner, provider: info.type }, "created_at")) await store.remove("integrations", old.id);
  }
  const saved = await store.insert<Integration>("integrations", {
    id: crypto.randomUUID(),
    owner,
    provider: info.type,
    name,
    base_url: base,
    key_enc: encryptKey(key),
    key_hint: key.slice(-4),
    created_at: new Date().toISOString(),
  });
  await logActivity(store, owner, "settings", `Added an API key for ${name}`);
  return view(saved);
});
