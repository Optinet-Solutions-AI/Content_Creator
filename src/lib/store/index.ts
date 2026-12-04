import "server-only";
import { localStore } from "./local";
import { supabaseStore } from "./supabase";

export type Table = "projects" | "scenes" | "jobs" | "campaigns" | "posts" | "brands" | "activity" | "social_accounts" | "folders" | "integrations" | "ai_models";

/**
 * Everything the app needs from a database and a file bucket.
 * Two implementations: Supabase (when its env vars are set) and local files
 * under .data/ (so the app runs on a laptop before Supabase is connected).
 */
export interface Store {
  /** The signed-in user's id, or null when nobody is signed in. */
  userId(): Promise<string | null>;
  insert<T extends { id: string }>(table: Table, row: T): Promise<T>;
  update<T>(table: Table, id: string, patch: Partial<T>): Promise<T>;
  get<T>(table: Table, id: string): Promise<T | null>;
  list<T>(table: Table, where: Record<string, string>, orderBy: string, ascending?: boolean): Promise<T[]>;
  remove(table: Table, id: string): Promise<void>;
  putFile(path: string, data: Buffer, contentType: string): Promise<void>;
  readFile(path: string): Promise<Buffer>;
  /** A URL the browser can load, or null when the file is served from this app's own disk. */
  signedUrl(path: string): Promise<string | null>;
  /** Delete every file directly inside a folder. */
  removeFolder(dir: string): Promise<void>;
}

export function supabaseConfigured(): boolean {
  // CONTENT_STORE=local forces local files even when the Supabase keys are set.
  if (process.env.CONTENT_STORE === "local") return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && supabaseKey());
}

export function supabaseKey(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
}

export async function getStore(): Promise<Store> {
  return supabaseConfigured() ? supabaseStore() : localStore();
}

/** The store plus the signed-in user, or a 401 response to return as-is. */
export async function authed(): Promise<{ store: Store; owner: string } | Response> {
  const store = await getStore();
  const owner = await store.userId();
  if (!owner) return Response.json({ error: "Sign in to continue." }, { status: 401 });
  return { store, owner };
}

export function fileUrl(path: string | null): string | null {
  return path ? `/api/files/${path}` : null;
}
