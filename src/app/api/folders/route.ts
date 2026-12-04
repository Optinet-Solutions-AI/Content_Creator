import { route } from "@/lib/http";
import type { Folder } from "@/lib/types";

export const GET = route(async ({ store, owner }) => store.list<Folder>("folders", { owner }, "name"));

/** A new library folder, for one brand (or for work with no brand). */
export const POST = route(async ({ store, owner, req }) => {
  const body = (await req.json()) as { name?: string; brand_id?: string | null };
  const name = body.name?.trim().slice(0, 60);
  if (!name) throw new Error("Type a name for the folder.");
  return store.insert<Folder>("folders", {
    id: crypto.randomUUID(),
    owner,
    brand_id: typeof body.brand_id === "string" && /^[0-9a-f-]{36}$/.test(body.brand_id) ? body.brand_id : null,
    name,
    created_at: new Date().toISOString(),
  });
});
