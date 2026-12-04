import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import { getBrand } from "@/lib/providers/brand";
import { fileUrl } from "@/lib/store";
import type { Brand } from "@/lib/types";

const TEXT_FIELDS = ["name", "website", "instagram", "facebook", "tiktok", "linkedin", "what_they_sell", "products", "audience", "tone", "market", "industry", "differentiator", "words_use", "words_avoid", "competitors"] as const;

const withLogo = (b: Brand | null) => (b ? { ...b, logo: fileUrl(b.logo_path) } : null);

export const GET = route(async ({ store, owner, brandId }) => ({ brand: withLogo(await getBrand(store, owner, brandId)) }));

/** Save the brand profile. Creates it on first save. */
export const PUT = route(async ({ store, owner, req, brandId }) => {
  const body = (await req.json()) as Partial<Brand>;
  const patch: Partial<Brand> = { updated_at: new Date().toISOString() };
  for (const k of TEXT_FIELDS) if (typeof body[k] === "string") patch[k] = body[k].trim().slice(0, 2000);
  if (Array.isArray(body.colors)) patch.colors = body.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8);
  // The catalog can be trimmed or renamed here; its photos must already be in this user's brand folder.
  if (Array.isArray(body.catalog)) {
    patch.catalog = body.catalog.slice(0, 12).map((c) => ({
      id: String(c.id),
      name: String(c.name ?? "").slice(0, 80),
      description: String(c.description ?? "").slice(0, 300),
      images: (Array.isArray(c.images) ? c.images : []).map(String).filter((p) => p.startsWith(`${owner}/brand/`) && !p.includes("..")).slice(0, 3),
    }));
  }
  const current = await getBrand(store, owner, brandId);
  const saved = current
    ? await store.update<Brand>("brands", current.id, patch)
    : await store.insert<Brand>("brands", {
        id: crypto.randomUUID(),
        owner,
        name: "",
        website: "",
        instagram: "",
        facebook: "",
        tiktok: "",
        linkedin: "",
        what_they_sell: "",
        products: "",
        audience: "",
        tone: "",
        market: "",
        industry: "",
        differentiator: "",
        words_use: "",
        words_avoid: "",
        competitors: "",
        colors: [],
        logo_path: null,
        updated_at: new Date().toISOString(),
        ...patch,
      });
  await logActivity(store, owner, "brand", `Updated the brand ${saved.name ? `"${saved.name}"` : "profile"}`, { brand_id: saved.id });
  return { brand: withLogo(saved) };
});
