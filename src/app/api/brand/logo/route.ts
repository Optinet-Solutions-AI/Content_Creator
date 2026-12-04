import { route } from "@/lib/http";
import { fileUrl } from "@/lib/store";
import type { Brand } from "@/lib/types";
import { getBrand } from "@/lib/providers/brand";

/** Upload the brand logo. Small images only, so it can travel through the app's own server. */
export const POST = route(async ({ store, owner, req, brandId }) => {
  const form = await req.formData();
  const file = form.get("logo");
  if (!(file instanceof File) || !file.size) throw new Error("Choose a logo image.");
  if (file.size > 4 * 1024 * 1024) throw new Error("The logo is over 4 MB. Use a smaller image.");
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error("The logo must be a PNG, JPG, WebP or SVG image.");
  const ext = file.type === "image/svg+xml" ? "svg" : file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${owner}/brand/logo-${crypto.randomUUID()}.${ext}`;
  await store.putFile(path, Buffer.from(await file.arrayBuffer()), file.type);
  const current = await getBrand(store, owner, brandId);
  if (!current) throw new Error("Save the brand profile once before adding a logo.");
  const saved = await store.update<Brand>("brands", current.id, { logo_path: path, updated_at: new Date().toISOString() });
  return { brand: { ...saved, logo: fileUrl(saved.logo_path) } };
});
