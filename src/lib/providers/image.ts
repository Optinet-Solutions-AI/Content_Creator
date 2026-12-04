import "server-only";
import { secret } from "../account";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { textPath } from "../text-shapes";
import type { ImageModel } from "../models";

// Frame makers: one still per shot, built from a prompt plus reference images.

export interface Ref {
  data: Buffer;
  mime: string;
}

export type Aspect = "9:16" | "4:5" | "1:1";
export const ASPECTS: Aspect[] = ["9:16", "4:5", "1:1"];

/** Stored size, and the size asked of OpenAI (its sides must be multiples of 16), for each shape. */
const SIZES: Record<Aspect, { w: number; h: number; openai: string }> = {
  "9:16": { w: 1080, h: 1920, openai: "1024x1536" },
  "4:5": { w: 1080, h: 1350, openai: "1024x1280" },
  "1:1": { w: 1080, h: 1080, openai: "1024x1024" },
};

/** Video frames are 9:16. Image posts can be any of the three shapes. */
export const FRAME_W = SIZES["9:16"].w;
export const FRAME_H = SIZES["9:16"].h;

/** Every picture is stored as a JPEG at its shape's size, whatever the model returned. */
export async function normalizeFrame(image: Buffer, aspect: Aspect = "9:16"): Promise<Buffer> {
  const { w, h } = SIZES[aspect];
  return sharp(image).resize(w, h, { fit: "cover" }).jpeg({ quality: 90 }).toBuffer();
}

async function gemini(model: ImageModel, prompt: string, refs: Ref[], aspect: Aspect): Promise<Buffer> {
  const ai = new GoogleGenAI({ apiKey: secret("gemini") });
  const res = await ai.models.generateContent({
    model: process.env.GEMINI_IMAGE_MODEL && model.id === "nano-banana" ? process.env.GEMINI_IMAGE_MODEL : model.apiModel,
    contents: [{ text: prompt }, ...refs.map((r) => ({ inlineData: { mimeType: r.mime, data: r.data.toString("base64") } }))],
    config: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: aspect, imageSize: "2K" } },
  });
  for (const part of res.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) return Buffer.from(part.inlineData.data, "base64");
  }
  throw new Error(`Google returned no image. ${res.text?.slice(0, 200) ?? ""}`.trim());
}

async function openai(model: ImageModel, prompt: string, refs: Ref[], aspect: Aspect): Promise<Buffer> {
  const apiModel = process.env.OPENAI_IMAGE_MODEL ?? model.apiModel;
  const headers = { Authorization: `Bearer ${secret("openai")}` };
  let res: Response;
  if (refs.length) {
    const form = new FormData();
    form.set("model", apiModel);
    form.set("prompt", prompt);
    form.set("size", SIZES[aspect].openai);
    form.set("quality", "medium");
    for (const [i, r] of refs.entries()) {
      form.append("image[]", new Blob([new Uint8Array(r.data)], { type: r.mime }), `ref${i}.${r.mime.split("/")[1] ?? "png"}`);
    }
    res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers, body: form });
  } else {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ model: apiModel, prompt, size: SIZES[aspect].openai, quality: "medium" }),
    });
  }
  const json = (await res.json()) as { data?: { b64_json?: string }[]; error?: { message?: string } };
  const b64 = json.data?.[0]?.b64_json;
  if (!res.ok || !b64) throw new Error(`OpenAI returned no image: ${json.error?.message ?? res.status}`);
  return Buffer.from(b64, "base64");
}


/**
 * fal.ai: one key, many image models. The synchronous endpoint returns image links.
 * Reference pictures go as data links in image_urls, which fal's edit models read; others ignore it.
 */
async function fal(model: ImageModel, prompt: string, refs: Ref[], aspect: Aspect): Promise<Buffer> {
  const key = secret("fal");
  if (!key) throw new Error("Add a fal.ai key on the API keys page.");
  const res = await fetch(`https://fal.run/${model.apiModel}`, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      aspect_ratio: aspect,
      num_images: 1,
      ...(refs.length ? { image_urls: refs.map((r) => `data:${r.mime};base64,${r.data.toString("base64")}`) } : {}),
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { images?: { url?: string }[]; detail?: unknown };
  const url = json.images?.[0]?.url;
  if (!res.ok || !url) throw new Error(`fal.ai returned no image: ${typeof json.detail === "string" ? json.detail : JSON.stringify(json.detail ?? res.status).slice(0, 300)}`);
  const img = await fetch(url);
  if (!img.ok) throw new Error(`Could not download the fal.ai image (${img.status}).`);
  return Buffer.from(await img.arrayBuffer());
}

function wrap(text: string, perLine: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if ((line + " " + word).trim().length > perLine) {
      lines.push(line.trim());
      line = word;
    } else line += " " + word;
  }
  if (line.trim()) lines.push(line.trim());
  if (lines.length > maxLines) lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,3}$/, "…");
  return lines.slice(0, maxLines);
}

/** A plain card with the shot written on it, for running the flow without an image key. */
async function placeholder(prompt: string, label: string, aspect: Aspect): Promise<Buffer> {
  const { w: FRAME_W, h: FRAME_H } = SIZES[aspect];
  const top = Math.min(640, FRAME_H * 0.33);
  const lines = wrap(prompt, 28, Math.max(3, Math.floor((FRAME_H - 900) / 76)));
  const text = lines.map((l, i) => textPath(l, 90, top + 120 + i * 76, 52, { fill: "#16212C" })).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME_W}" height="${FRAME_H}">
    <rect width="100%" height="100%" fill="#DDE3E8"/>
    <rect x="50" y="50" width="${FRAME_W - 100}" height="${FRAME_H - 100}" fill="none" stroke="#16212C" stroke-width="4" stroke-dasharray="18 14"/>
    ${textPath(label, 90, top, 130, { fill: "#16212C" })}
    ${text}
    ${textPath("Placeholder frame. Connect an image model.", 90, FRAME_H - 110, 30, { fill: "#5A6772" })}
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export function imageReady(model: ImageModel): boolean {
  if (model.via === "gemini") return Boolean(secret("gemini"));
  if (model.via === "openai") return Boolean(secret("openai"));
  if (model.via === "fal") return Boolean(secret("fal"));
  return true;
}

export async function renderFrame(opts: {
  model: ImageModel;
  prompt: string;
  refs: Ref[];
  /** Short text for the placeholder card, e.g. "Shot 2". */
  label: string;
  /** Plain description of the shot, shown on the placeholder card. */
  cardText: string;
  aspect?: Aspect;
}): Promise<Buffer> {
  const { model, prompt, refs } = opts;
  const aspect = opts.aspect ?? "9:16";
  let raw: Buffer;
  if (model.via === "gemini") raw = await gemini(model, prompt, refs, aspect);
  else if (model.via === "openai") raw = await openai(model, prompt, refs, aspect);
  else if (model.via === "fal") raw = await fal(model, prompt, refs, aspect);
  else raw = await placeholder(opts.cardText, opts.label, aspect);
  return normalizeFrame(raw, aspect);
}
