import type { Store } from "@/lib/store";
import { logActivity } from "@/lib/activity";
import { brandCookieHeader } from "@/lib/brands";
import { NotFound, route } from "@/lib/http";
import type { Brand, Folder, Project } from "@/lib/types";

async function own(store: Store, owner: string, id: string): Promise<Brand> {
  const brand = await store.get<Brand>("brands", id);
  if (!brand || brand.owner !== owner) throw new NotFound("That brand");
  return brand;
}

/** Switch to this brand: Home, Brand, the library and new work all use it. */
export const POST = route<{ id: string }>(async ({ store, owner, params }) => {
  const brand = await own(store, owner, params.id);
  return Response.json({ id: brand.id }, { headers: { "Set-Cookie": brandCookieHeader(brand.id) } });
});

/**
 * Delete a brand. What was made for it stays in the library under "No brand"; its folders go
 * (their contents stay). Connected social accounts are not touched.
 */
export const DELETE = route<{ id: string }>(async ({ store, owner, params, brandId }) => {
  const brand = await own(store, owner, params.id);
  // The database does this itself (on delete set null / cascade); the local store needs it done by hand.
  for (const p of await store.list<Project>("projects", { owner }, "created_at")) {
    if (p.brand_id === brand.id) await store.update<Project>("projects", p.id, { brand_id: null });
  }
  for (const f of await store.list<Folder>("folders", { owner }, "created_at").catch(() => [])) {
    if (f.brand_id === brand.id) await store.remove("folders", f.id);
  }
  await store.remove("brands", brand.id);
  await logActivity(store, owner, "brand", `Deleted the brand "${brand.name || brand.website}"`);
  const headers: HeadersInit = brandId === brand.id ? { "Set-Cookie": brandCookieHeader(null) } : {};
  return Response.json({ ok: true }, { headers });
});
