import { connections } from "@/lib/connections";
import { route } from "@/lib/http";
import { fileUrl } from "@/lib/store";
import type { Brand } from "@/lib/types";

/** Everything the Create page needs in one go: every brand with its products, which one was used last, and what is connected. */
export const GET = route(async ({ store, owner, brandId }) => {
  const brands = await store.list<Brand>("brands", { owner }, "updated_at", false);
  return {
    current: brands.find((b) => b.id === brandId)?.id ?? brands[0]?.id ?? null,
    brands: brands.map((b) => ({
      id: b.id,
      name: b.name || b.website || "Unnamed brand",
      logo: fileUrl(b.logo_path),
      ready: Boolean(b.name && b.catalog?.length),
      catalog: (b.catalog ?? []).map((c) => ({ id: c.id, name: c.name, image: c.images[0] ? `/api/files/${c.images[0]}` : null })),
    })),
    connections: { ...connections(), userId: owner },
  };
});
