// The model list and its prices. Safe to import from both server and browser code.
//
// Prices are the makers' published list prices, read from their own docs on
// 2026-11-30, converted to US dollars per second of 9:16 video (or per image).
// They are estimates for showing cost before spending; the invoice is the truth.

export type Resolution = "480p" | "720p" | "1080p";

export interface VideoModel {
  id: string;
  name: string;
  maker: string;
  /** Which adapter talks to it. */
  via: "kling" | "byteplus" | "sand" | "animatic" | "mac-mini";
  /** The model name the maker's API expects. */
  apiModel: string;
  /** Dollars per second of output, by resolution. Lowest first. */
  rates: Partial<Record<Resolution, number>>;
  /** Shortest and longest clip the model will make, in whole seconds. */
  minSeconds: number;
  maxSeconds: number;
  note: string;
}

export const VIDEO_MODELS: VideoModel[] = [
  {
    id: "kling-4-flash",
    name: "Kling 4.0 Flash",
    maker: "Kuaishou",
    via: "kling",
    apiModel: "kling-4.0-flash",
    rates: { "720p": 0.094 },
    minSeconds: 3,
    maxSeconds: 20,
    note: "Fast, 720p only. Good for drafts. Uses Kling 4.0 packs (0.6 units a second).",
  },
  {
    id: "kling-4",
    name: "Kling 4.0",
    maker: "Kuaishou",
    via: "kling",
    apiModel: "kling-4.0",
    rates: { "720p": 0.157, "1080p": 0.235 },
    minSeconds: 3,
    maxSeconds: 30,
    note: "Kling's newest. Uses Kling 4.0 packs (1 unit a second at 720p, 1.5 at 1080p).",
  },
  {
    id: "kling-3",
    name: "Kling 3.0",
    maker: "Kuaishou",
    via: "kling",
    apiModel: "kling-3.0",
    rates: { "720p": 0.084, "1080p": 0.112 },
    minSeconds: 3,
    maxSeconds: 15,
    note: "Strong on people and fabric. Not covered by Kling 4.0 packs.",
  },
  {
    id: "seedance-2",
    name: "Seedance 2.0",
    maker: "ByteDance",
    via: "byteplus",
    apiModel: "dreamina-seedance-2-0-260128",
    rates: { "480p": 0.0703, "720p": 0.1512, "1080p": 0.3742 },
    minSeconds: 4,
    maxSeconds: 15,
    note: "Rejects frames that contain a real person's face.",
  },
  {
    id: "seedance-2-mini",
    name: "Seedance 2.0 Mini",
    maker: "ByteDance",
    via: "byteplus",
    apiModel: "dreamina-seedance-2-0-mini-260615",
    rates: { "480p": 0.0352, "720p": 0.0756 },
    minSeconds: 4,
    maxSeconds: 15,
    note: "Cheapest paid drafts. Tops out at 720p.",
  },
  {
    id: "magi-2",
    name: "Magi 2",
    maker: "Sand AI",
    via: "sand",
    apiModel: "magi-2",
    rates: { "1080p": 0.08 },
    minSeconds: 4,
    maxSeconds: 30,
    note: "1080p only, so a draft costs the same as a final.",
  },
  {
    id: "mac-mini",
    name: "Mac mini",
    maker: "Your own machine",
    via: "mac-mini",
    apiModel: "ltx-2.3-distilled",
    rates: { "480p": 0, "720p": 0 },
    minSeconds: 2,
    maxSeconds: 10,
    note: "Free, a few minutes per clip. Not connected yet.",
  },
  {
    id: "animatic",
    name: "Moving stills",
    maker: "Built in",
    via: "animatic",
    apiModel: "animatic",
    rates: { "720p": 0, "1080p": 0 },
    minSeconds: 1,
    maxSeconds: 30,
    note: "A slow zoom on each approved frame. Free and instant, for checking pace.",
  },
];

export interface ImageModel {
  id: string;
  name: string;
  maker: string;
  via: "gemini" | "openai" | "placeholder";
  apiModel: string;
  /** Dollars per frame. */
  rate: number;
  note: string;
}

export const IMAGE_MODELS: ImageModel[] = [
  {
    id: "nano-banana",
    name: "Nano Banana 2.1",
    maker: "Google",
    via: "gemini",
    apiModel: "gemini-nano-banana-2.1",
    rate: 0.0504,
    note: "Fast and cheap. Good at keeping a product the same across frames.",
  },
  {
    id: "nano-banana-pro",
    name: "Nano Banana Pro",
    maker: "Google",
    via: "gemini",
    apiModel: "gemini-3-pro-image",
    rate: 0.134,
    note: "Sharper detail, at nearly three times the price.",
  },
  {
    id: "gpt-image",
    name: "GPT Image 2",
    maker: "OpenAI",
    via: "openai",
    apiModel: "gpt-image-2",
    rate: 0.041,
    note: "An alternative look when Nano Banana misses.",
  },
  {
    id: "placeholder",
    name: "Placeholder cards",
    maker: "Built in",
    via: "placeholder",
    apiModel: "placeholder",
    rate: 0,
    note: "Plain cards with the shot written on them. For trying the flow without a key.",
  },
];

export function videoModel(id: string): VideoModel {
  return VIDEO_MODELS.find((m) => m.id === id) ?? VIDEO_MODELS[VIDEO_MODELS.length - 1];
}

export function imageModel(id: string): ImageModel {
  return IMAGE_MODELS.find((m) => m.id === id) ?? IMAGE_MODELS[IMAGE_MODELS.length - 1];
}

export function resolutionsOf(m: VideoModel): Resolution[] {
  return (["480p", "720p", "1080p"] as Resolution[]).filter((r) => m.rates[r] !== undefined);
}

/** Drafts always use the cheapest resolution a model offers. */
export function draftResolution(m: VideoModel): Resolution {
  return resolutionsOf(m)[0];
}

export function finalResolution(m: VideoModel, wanted?: string): Resolution {
  const all = resolutionsOf(m);
  return all.includes(wanted as Resolution) ? (wanted as Resolution) : all[all.length - 1];
}

/**
 * Seconds the maker bills for. Models have a minimum clip length, so a 2-second
 * shot on a 4-second-minimum model is generated (and billed) as 4 seconds, then
 * trimmed when the clips are joined.
 */
export function billedSeconds(m: VideoModel, seconds: number): number {
  return Math.min(m.maxSeconds, Math.max(m.minSeconds, Math.ceil(seconds)));
}

export function clipCost(m: VideoModel, resolution: Resolution, seconds: number): number {
  return (m.rates[resolution] ?? 0) * billedSeconds(m, seconds);
}

/** 9:16 pixel size for a resolution name. */
export function pixelSize(resolution: Resolution): { width: number; height: number } {
  if (resolution === "480p") return { width: 480, height: 854 };
  if (resolution === "720p") return { width: 720, height: 1280 };
  return { width: 1080, height: 1920 };
}

export function money(n: number): string {
  if (n === 0) return "Free";
  return n < 0.1 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`;
}
