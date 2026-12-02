import "server-only";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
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
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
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
  const headers = { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` };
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

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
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
  const lines = wrap(prompt, 30, Math.max(3, Math.floor((FRAME_H - 900) / 76)));
  const text = lines
    .map((l, i) => `<text x="90" y="${Math.min(760, FRAME_H * 0.33 + 120) + i * 76}" font-family="Arial, sans-serif" font-size="52" fill="#16212C">${escapeXml(l)}</text>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME_W}" height="${FRAME_H}">
    <rect width="100%" height="100%" fill="#DDE3E8"/>
    <rect x="50" y="50" width="${FRAME_W - 100}" height="${FRAME_H - 100}" fill="none" stroke="#16212C" stroke-width="4" stroke-dasharray="18 14"/>
    <text x="90" y="${Math.min(640, FRAME_H * 0.33)}" font-family="Arial, sans-serif" font-size="150" font-weight="700" fill="#16212C">${escapeXml(label)}</text>
    ${text}
    <text x="90" y="${FRAME_H - 110}" font-family="Arial, sans-serif" font-size="40" fill="#5A6772">Placeholder. Connect an image model for a real frame.</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export function imageReady(model: ImageModel): boolean {
  if (model.via === "gemini") return Boolean(process.env.GEMINI_API_KEY);
  if (model.via === "openai") return Boolean(process.env.OPENAI_API_KEY);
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
  else raw = await placeholder(opts.cardText, opts.label, aspect);
  return normalizeFrame(raw, aspect);
}
