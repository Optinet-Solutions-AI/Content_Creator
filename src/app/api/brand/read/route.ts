import sharp from "sharp";
import { route } from "@/lib/http";
import { getBrand, publicUrl, readWebsite } from "@/lib/providers/brand";
import { fileUrl } from "@/lib/store";
import type { Brand, CatalogItem } from "@/lib/types";

export const maxDuration = 120;

/** Download one photo and store it as a JPEG no larger than 1600 px. Null when it is unusable or tiny. */
async function photo(address: string): Promise<Buffer | null> {
  try {
    const res = await fetch(publicUrl(address), { headers: { "User-Agent": "Mozilla/5.0 (compatible; ContentCreatorBot/1.0)" }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > 12_000_000) return null;
    const img = sharp(data).rotate();
    const meta = await img.metadata();
    if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < 300) return null;
    return await img.resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  } catch {
    return null;
  }
}

/**
 * Read a website. The text fields are returned for the page to fill in and save.
 * The logo and the catalog (what the business sells, with photos) are saved straight away:
 * a logo the user uploaded is never replaced, and the catalog is replaced by what the site shows now.
 */
export const POST = route(async ({ store, owner, req, brandId }) => {
  const { url } = (await req.json()) as { url?: string };
  if (!url?.trim()) throw new Error("Type the website address first.");
  const { logo, catalog: found, ...facts } = await readWebsite(url);

  let brand = await getBrand(store, owner, brandId);
  brand ??= await store.insert<Brand>("brands", {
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
    differentiator: "",
    words_use: "",
    words_avoid: "",
    competitors: "",
    colors: [],
    logo_path: null,
    updated_at: new Date().toISOString(),
  });

  // A different website is a different business, so its logo and catalog replace the old ones outright.
  const host = (u: string) => u.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  const newSite = Boolean(brand.website && host(brand.website) !== host(url));

  const patch: Partial<Brand> = {};
  let logoSource: string | null = null;
  // Replace a logo only if this reader made it (or it is empty), or the site changed. One the user uploaded for this site is kept.
  let replaceable = newSite || !brand.logo_path || brand.logo_path.includes("/logo-auto-");
  if (!replaceable && brand.logo_path) {
    const old = await store.readFile(brand.logo_path).catch(() => null);
    replaceable = !old || old.length < 1024;
  }
  if (logo && replaceable) {
    patch.logo_path = `${owner}/brand/logo-auto-${crypto.randomUUID()}.png`;
    await store.putFile(patch.logo_path, logo.png, "image/png");
    logoSource = logo.source;
  }

  // The same photo can show several items; download each once.
  const stored = new Map<string, string | null>();
  const catalog: CatalogItem[] = [];
  for (const item of found) {
    const images: string[] = [];
    for (const address of item.imageUrls) {
      if (!stored.has(address)) {
        const data = await photo(address);
        const path = data ? `${owner}/brand/item-${crypto.randomUUID()}.jpg` : null;
        if (data && path) await store.putFile(path, data, "image/jpeg");
        stored.set(address, path);
      }
      const path = stored.get(address);
      if (path) images.push(path);
    }
    catalog.push({ id: crypto.randomUUID(), name: item.name, description: item.description, images });
  }
  if (catalog.length || newSite) patch.catalog = catalog;
  if (newSite) patch.website = url.trim();

  if (Object.keys(patch).length) {
    brand = await store.update<Brand>("brands", brand.id, { ...patch, updated_at: new Date().toISOString() });
  }
  return { ...facts, logo: patch.logo_path ? fileUrl(patch.logo_path) : null, logo_source: logoSource, catalog: brand.catalog ?? [] };
});
