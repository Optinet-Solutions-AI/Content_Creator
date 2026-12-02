import { route } from "@/lib/http";
import { getBrand, readWebsite } from "@/lib/providers/brand";
import { fileUrl } from "@/lib/store";
import type { Brand } from "@/lib/types";

export const maxDuration = 60;

/**
 * Read a website and return what it says about the business. The text fields are only returned
 * for the page to fill in; the logo is saved straight away, unless the user uploaded their own.
 */
export const POST = route(async ({ store, owner, req }) => {
  const { url } = (await req.json()) as { url?: string };
  if (!url?.trim()) throw new Error("Type the website address first.");
  const { logo, ...facts } = await readWebsite(url);

  let logoUrl: string | null = null;
  let logoSource: string | null = null;
  const brand = await getBrand(store, owner);
  // Replace a logo only if this reader made it (or it is empty). One the user uploaded is kept.
  let replaceable = !brand?.logo_path || brand.logo_path.includes("/logo-auto-");
  if (!replaceable && brand?.logo_path) {
    const old = await store.readFile(brand.logo_path).catch(() => null);
    replaceable = !old || old.length < 1024;
  }
  if (logo && replaceable) {
    const path = `${owner}/brand/logo-auto-${crypto.randomUUID()}.png`;
    await store.putFile(path, logo.png, "image/png");
    const now = new Date().toISOString();
    if (brand) await store.update<Brand>("brands", brand.id, { logo_path: path, updated_at: now });
    else {
      await store.insert<Brand>("brands", {
        id: crypto.randomUUID(),
        owner,
        name: "",
        website: url.trim(),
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
        colors: [],
        logo_path: path,
        updated_at: now,
      });
    }
    logoUrl = fileUrl(path);
    logoSource = logo.source;
  }
  return { ...facts, logo: logoUrl, logo_source: logoSource };
});
