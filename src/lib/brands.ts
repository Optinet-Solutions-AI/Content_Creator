import "server-only";
import type { Store } from "./store";
import type { Brand } from "./types";

/** A new, empty brand. The Brand page fills it in from its website. */
export async function createBrand(store: Store, owner: string, name: string, website = ""): Promise<Brand> {
  return store.insert<Brand>("brands", {
    id: crypto.randomUUID(),
    owner,
    name: name.trim().slice(0, 120),
    website: website.trim().slice(0, 300),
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
    catalog: [],
    logo_path: null,
    updated_at: new Date().toISOString(),
  });
}

/** Make this brand the one the app works on, in this browser. */
export function brandCookieHeader(id: string | null): string {
  return id ? `brand=${id}; Path=/; Max-Age=31536000; SameSite=Lax` : "brand=; Path=/; Max-Age=0; SameSite=Lax";
}
