import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import { IMAGE_MODELS, VIDEO_MODELS, type ModelRow, type Resolution } from "@/lib/models";
import type { Integration } from "@/lib/sources";

const VIDEO_VIA = ["kling", "byteplus", "sand", "fal", "ark"];
const IMAGE_VIA = ["gemini", "openai", "fal"];
const num = (v: unknown, min: number, max: number) => {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};

/**
 * Edit a built-in model (send its model_id) or add a model (send no model_id).
 * Edits are stored apart from the built-in list, so removing them restores the original.
 */
export const PUT = route(async ({ store, owner, req }) => {
  const b = (await req.json()) as Partial<ModelRow>;
  const builtInVideo = VIDEO_MODELS.find((m) => m.id === b.model_id);
  const builtInImage = IMAGE_MODELS.find((m) => m.id === b.model_id);
  const builtIn = builtInVideo ?? builtInImage;
  const existing = b.model_id ? (await store.list<ModelRow>("ai_models", { owner, model_id: b.model_id }, "created_at"))[0] : undefined;
  if (b.model_id && !builtIn && !existing) throw new Error("That model was not found.");
  const kind: "video" | "image" = builtInVideo ? "video" : builtInImage ? "image" : (existing?.kind ?? (b.kind === "image" ? "image" : "video"));

  const name = String(b.name ?? "").trim().slice(0, 60);
  const apiModel = String(b.api_model ?? "").trim().slice(0, 200);
  let via = existing?.via ?? "";
  let source_id: string | null = existing?.source_id ?? null;
  if (!builtIn) {
    if (!name) throw new Error("Give the model a name.");
    if (!apiModel) throw new Error("Type the model's API name, as the service's docs give it.");
    via = String(b.via ?? via);
    // A source added on the API keys page is picked by its id.
    if (/^[0-9a-f-]{36}$/.test(via)) {
      const src = await store.get<Integration>("integrations", via);
      if (!src || src.owner !== owner) throw new Error("Pick where the model runs.");
      source_id = src.id;
      via = "ark";
    } else source_id = null;
    if (!(kind === "video" ? VIDEO_VIA : IMAGE_VIA).includes(via)) throw new Error("Pick where the model runs.");
  }

  const rates: Partial<Record<Resolution, number>> = {};
  for (const r of ["480p", "720p", "1080p"] as Resolution[]) {
    const n = num(b.rates?.[r], 0, 10);
    if (n !== null) rates[r] = n;
  }
  if (kind === "video" && !Object.keys(rates).length && !builtIn) throw new Error("Give at least one resolution a price per second (0 for free).");
  const minS = num(b.min_seconds, 1, 60) ?? builtInVideo?.minSeconds ?? 3;
  const maxS = Math.max(minS, num(b.max_seconds, 1, 60) ?? builtInVideo?.maxSeconds ?? 10);

  const row = {
    kind,
    name,
    maker: String(b.maker ?? "").trim().slice(0, 60),
    via,
    source_id,
    api_model: apiModel,
    rates,
    rate: kind === "image" ? (num(b.rate, 0, 10) ?? builtInImage?.rate ?? 0) : 0,
    min_seconds: kind === "video" ? minS : 0,
    max_seconds: kind === "video" ? maxS : 0,
    note: String(b.note ?? "").trim().slice(0, 300),
    hidden: Boolean(b.hidden),
  };
  const saved = existing
    ? await store.update<ModelRow>("ai_models", existing.id, row)
    : await store.insert<ModelRow>("ai_models", {
        id: crypto.randomUUID(),
        owner,
        model_id: builtIn
          ? builtIn.id
          : `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30)}-${crypto.randomUUID().slice(0, 4)}`,
        created_at: new Date().toISOString(),
        ...row,
      });
  await logActivity(store, owner, "settings", `${builtIn || existing ? "Edited" : "Added"} the model ${saved.name || builtIn?.name}`);
  return saved;
});
