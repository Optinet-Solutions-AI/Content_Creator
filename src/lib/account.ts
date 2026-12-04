import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mergeModels, type Catalog, type ModelRow } from "./models";
import { SOURCES, sourceInfo, type Integration, type SourceType } from "./sources";
import type { Store } from "./store";

// What the signed-in account has added in the app: API keys (API keys page) and model edits (Models page).
// Loaded once per request by route() and read anywhere below it, so providers need no extra arguments.
// A key added in the app wins over the same key set on the server.

interface AccountCtx {
  sources: Integration[];
  catalog: Catalog;
}

const als = new AsyncLocalStorage<AccountCtx>();

/** Load the account's keys and models. Missing tables (migration not run yet) mean none. */
export async function loadAccount(store: Store, owner: string): Promise<AccountCtx> {
  const [sources, rows] = await Promise.all([
    store.list<Integration>("integrations", { owner }, "created_at").catch(() => []),
    store.list<ModelRow>("ai_models", { owner }, "created_at").catch(() => []),
  ]);
  return { sources, catalog: mergeModels(rows) };
}

export function withAccount<T>(ctx: AccountCtx, fn: () => T): T {
  return als.run(ctx, fn);
}

export function catalog(): Catalog {
  return als.getStore()?.catalog ?? mergeModels([]);
}

function added(type: SourceType): Integration | undefined {
  return als.getStore()?.sources.find((s) => s.provider === type);
}

function open(s: Integration): string | undefined {
  try {
    return decryptKey(s.key_enc);
  } catch {
    return undefined;
  }
}

/** The key for a built-in source: added in the app, else set on the server. */
export function secret(type: SourceType): string | undefined {
  const s = added(type);
  const fromApp = s ? open(s) : undefined;
  const env = sourceInfo(type)?.env;
  return fromApp || (env ? process.env[env] : undefined) || undefined;
}

/** The address for a built-in source. */
export function sourceBase(type: SourceType): string {
  const info = sourceInfo(type);
  const s = added(type);
  return s?.base_url || (info?.baseEnv ? process.env[info.baseEnv] : undefined) || info?.defaultBase || "";
}

/** One added source by id, with its key, for sources that can be added more than once. */
export function sourceById(id: string): { name: string; base: string; key: string } | null {
  const s = als.getStore()?.sources.find((x) => x.id === id);
  const key = s ? open(s) : undefined;
  return s && key ? { name: s.name || sourceInfo(s.provider)?.name || "That service", base: s.base_url, key } : null;
}

/** Which sources have a usable key: by type for built-in sources, by id for added ones. */
export function sourcesReady(): Record<string, boolean> {
  const ready: Record<string, boolean> = {};
  for (const info of SOURCES) if (!info.multiple) ready[info.type] = Boolean(secret(info.type));
  for (const s of als.getStore()?.sources ?? []) if (sourceInfo(s.provider)?.multiple) ready[s.id] = Boolean(open(s));
  return ready;
}

// Keys are stored encrypted (AES-256-GCM). The encryption key comes from the server's settings, never the database.
function cipherKey(): Buffer {
  const secretValue =
    process.env.TOKEN_ENCRYPTION_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || (process.env.CONTENT_STORE === "local" || !process.env.VERCEL ? "local-only" : "");
  if (!secretValue) throw new Error("Saving keys needs TOKEN_ENCRYPTION_KEY (any long random text) set on the server.");
  return createHash("sha256").update(`content-creator-api-keys:${secretValue}`).digest();
}

export function encryptKey(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["k1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptKey(sealed: string): string {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "k1" || !iv || !tag || !data) throw new Error("unreadable");
  const decipher = createDecipheriv("aes-256-gcm", cipherKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

/** True when a stored key can still be read (it cannot if the server's encryption setting changed). */
export function keyReadable(s: Integration): boolean {
  return Boolean(open(s));
}
