import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Store, Table } from "./index";
import { supabaseKey } from "./index";

const BUCKET = "media";

/** A Supabase client that acts as the signed-in user, so row-level security applies. */
export async function serverClient() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, supabaseKey()!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Called from a place that cannot set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export async function supabaseStore(): Promise<Store> {
  const sb = await serverClient();
  return {
    async userId() {
      const { data } = await sb.auth.getUser();
      return data.user?.id ?? null;
    },
    async insert(table, row) {
      return must(await sb.from(table).insert(row).select().single());
    },
    async update<T>(table: Table, id: string, patch: Partial<T>) {
      const row = patch as Record<string, unknown>;
      return must(await sb.from(table).update(row).eq("id", id).select().single()) as T;
    },
    async get<T>(table: Table, id: string) {
      return must(await sb.from(table).select("*").eq("id", id).maybeSingle()) as T | null;
    },
    async list<T>(table: Table, where: Record<string, string>, orderBy: string, ascending = true) {
      let q = sb.from(table).select("*");
      for (const [k, v] of Object.entries(where)) q = q.eq(k, v);
      return must(await q.order(orderBy, { ascending })) as T[];
    },
    async remove(table, id) {
      // scenes and jobs go with their project through "on delete cascade".
      must(await sb.from(table).delete().eq("id", id).select());
    },
    async putFile(path, data, contentType) {
      const { error } = await sb.storage.from(BUCKET).upload(path, data, { contentType, upsert: true });
      if (error) throw new Error(error.message);
    },
    async readFile(path) {
      const { data, error } = await sb.storage.from(BUCKET).download(path);
      if (error || !data) throw new Error(error?.message ?? "File not found");
      return Buffer.from(await data.arrayBuffer());
    },
    async signedUrl(path) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
    async removeFolder(dir) {
      const { data } = await sb.storage.from(BUCKET).list(dir, { limit: 1000 });
      if (data?.length) await sb.storage.from(BUCKET).remove(data.map((f) => `${dir}/${f.name}`));
    },
  };
}
