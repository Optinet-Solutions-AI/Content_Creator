import { logActivity } from "@/lib/activity";
import { createBrand, brandCookieHeader } from "@/lib/brands";
import { route } from "@/lib/http";
import { getBrand } from "@/lib/providers/brand";
import { fileUrl } from "@/lib/store";
import type { Brand, Project } from "@/lib/types";

/** Every brand, with how much has been made for each, and which one is in use. */
export const GET = route(async ({ store, owner, brandId }) => {
  const [brands, projects, current] = await Promise.all([
    store.list<Brand>("brands", { owner }, "name"),
    store.list<Project>("projects", { owner }, "created_at", false),
    getBrand(store, owner, brandId),
  ]);
  return {
    current: current?.id ?? null,
    brands: brands.map((b) => {
      const made = projects.filter((p) => p.brand_id === b.id);
      return {
        id: b.id,
        name: b.name,
        website: b.website,
        logo: fileUrl(b.logo_path),
        colors: b.colors ?? [],
        items: b.catalog?.length ?? 0,
        videos: made.filter((p) => (p.kind ?? "video") === "video").length,
        images: made.filter((p) => p.kind === "image").length,
        updated_at: b.updated_at,
      };
    }),
  };
});

/** Add a brand and switch to it. */
export const POST = route(async ({ store, owner, req }) => {
  const body = (await req.json().catch(() => ({}))) as { name?: string; website?: string };
  if (!body.name?.trim() && !body.website?.trim()) throw new Error("Type the brand's name or website.");
  const brand = await createBrand(store, owner, body.name ?? "", body.website ?? "");
  await logActivity(store, owner, "brand", `Added the brand "${brand.name || brand.website}"`, { brand_id: brand.id });
  return Response.json({ id: brand.id }, { headers: { "Set-Cookie": brandCookieHeader(brand.id) } });
});
