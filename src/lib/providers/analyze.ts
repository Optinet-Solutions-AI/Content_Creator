import "server-only";
import { GoogleGenAI, createPartFromUri } from "@google/genai";
import { sampleStills, videoDuration } from "../ffmpeg";

// The breakdown step: turn a reference video (or a written idea) into a list of shots,
// and fill in whatever the user left blank about the product.

export interface Shot {
  /** Where the shot starts in the reference video, in seconds. */
  start: number;
  duration: number;
  original: string;
  shot: string;
  motion: string;
  on_screen_text: string;
}

export interface Breakdown {
  summary: string;
  /** True when no AI model was available and the built-in fallback was used. */
  demo: boolean;
  /** Suggestions for fields the user may have left blank. */
  title: string;
  product_name: string;
  product_notes: string;
  shots: Shot[];
}

export interface Photo {
  data: Buffer;
  mime: string;
}

export interface Brief {
  product_name: string;
  product_notes: string;
  changes: string;
  idea: string;
  /** Product photos, so the model can describe the product itself. */
  photos: Photo[];
  /** The business, from the Brand profile, as a few lines. Empty when there is none. */
  brand?: string;
}

export const ANALYSIS_COST = 0.03;

const VIDEO_TASK =
  "Split it into its shots, one entry per camera cut, with start and end times in seconds (one decimal).\n" +
  "For each shot: `original` says what the reference shows; `shot` describes OUR version as a single still image " +
  "(same framing, setting, pose and mood, but with our product in place of theirs and the changes the owner asked for applied; " +
  "never mention the reference brand, its logo, or its text); `motion` says how the camera and subject move; " +
  "`on_screen_text` adapts any text overlay for our product, or is empty.";

const IDEA_TASK =
  "Plan a vertical 9:16 short video ad of 15 to 25 seconds as 4 to 7 shots. Open with a hook in the first two seconds and end on the product with a clear call to action.\n" +
  "For each shot: `shot` describes a single still image; `motion` says how the camera and subject move; `on_screen_text` is a short overlay or empty; " +
  "`original` is empty; start and end times are in seconds and run back to back from 0.";

const PRODUCT_TASK =
  "Also fill in three fields about our product. `product_name`: a short plain name for it; keep the name the owner gave if there is one. " +
  "`product_notes`: one sentence listing the visible details an image model must not change (shape, length, colour, material, pattern, distinctive parts); " +
  "keep what the owner wrote and add what the photos show. `title`: a name of three to six words for this video.";

const SHOT_FIELDS = {
  start_seconds: { type: "number" },
  end_seconds: { type: "number" },
  original: { type: "string", description: "What this shot shows in the reference video. Empty when there is no reference." },
  shot: { type: "string", description: "What our version of this shot shows, written as a description of one still image." },
  motion: { type: "string", description: "Camera movement and subject movement during the shot." },
  on_screen_text: { type: "string", description: "Text overlay for our version, or empty." },
};

/** One schema for both services. OpenAI needs every object closed and every property required. */
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "title", "product_name", "product_notes", "shots"],
  properties: {
    summary: { type: "string", description: "Two or three sentences: what the video sells, how it hooks the viewer, and why it works." },
    title: { type: "string" },
    product_name: { type: "string" },
    product_notes: { type: "string" },
    shots: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: Object.keys(SHOT_FIELDS), properties: SHOT_FIELDS },
    },
  },
};

function briefText(b: Brief): string {
  return [
    b.brand && `The business we make it for:\n${b.brand}`,
    `Our product or service: ${b.product_name || "(not named; work it out from the photos)"}.`,
    b.product_notes && `About it, from the owner: ${b.product_notes}`,
    b.changes && `Changes the owner wants: ${b.changes}`,
    b.photos.length ? `${b.photos.length} product photo${b.photos.length > 1 ? "s are" : " is"} attached.` : "No product photo was given.",
    PRODUCT_TASK,
  ]
    .filter(Boolean)
    .join("\n");
}

function round(n: number): number {
  return Math.max(1, Math.round(n * 2) / 2);
}

function parse(text: string | undefined | null): Breakdown {
  const json = JSON.parse(text || "{}") as {
    summary?: string;
    title?: string;
    product_name?: string;
    product_notes?: string;
    shots?: { start_seconds: number; end_seconds: number; original: string; shot: string; motion: string; on_screen_text: string }[];
  };
  if (!json.shots?.length) throw new Error("The model returned no shots.");
  return {
    summary: json.summary ?? "",
    demo: false,
    title: json.title ?? "",
    product_name: json.product_name ?? "",
    product_notes: json.product_notes ?? "",
    shots: json.shots.slice(0, 16).map((s) => ({
      start: Math.max(0, s.start_seconds),
      duration: round(s.end_seconds - s.start_seconds),
      original: s.original,
      shot: s.shot,
      motion: s.motion,
      on_screen_text: s.on_screen_text,
    })),
  };
}

/** Which service reads videos: Google if it has a key (it watches the video itself), else OpenAI (it reads stills). */
export function analysisVia(): "gemini" | "openai" | null {
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  return null;
}

// ---- OpenAI ----

type OpenAIPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "low" | "high" } };

const dataUrl = (p: Photo) => `data:${p.mime};base64,${p.data.toString("base64")}`;

function photoParts(photos: Photo[]): OpenAIPart[] {
  return photos.flatMap((p, i) => [
    { type: "text", text: `Our product, photo ${i + 1}:` } as OpenAIPart,
    { type: "image_url", image_url: { url: dataUrl(p), detail: "high" } } as OpenAIPart,
  ]);
}

async function askOpenAI(content: OpenAIPart[]): Promise<Breakdown> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_ANALYSIS_MODEL ?? "gpt-5.5",
      messages: [{ role: "user", content }],
      response_format: { type: "json_schema", json_schema: { name: "breakdown", strict: true, schema: SCHEMA } },
    }),
  });
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`OpenAI could not read this: ${json.error?.message ?? res.status}`);
  return parse(json.choices?.[0]?.message?.content);
}

/** OpenAI cannot take a video file, so it gets stills with the second each was taken at. */
async function videoViaOpenAI(video: Buffer, brief: Brief): Promise<Breakdown> {
  const stills = await sampleStills(video, 2, 40);
  const total = await videoDuration(video);
  const content: OpenAIPart[] = [
    {
      type: "text",
      text:
        `These are ${stills.length} stills from a ${total.toFixed(1)}-second video ad we want to recreate for a different business. ` +
        "Each still is labelled with the second it was taken at. A cut happens where the picture changes between two stills.\n" +
        `${VIDEO_TASK}\n\n${briefText(brief)}`,
    },
    ...photoParts(brief.photos),
  ];
  for (const s of stills) {
    content.push({ type: "text", text: `Reference video at ${s.at}s:` });
    content.push({ type: "image_url", image_url: { url: dataUrl({ data: s.data, mime: "image/jpeg" }), detail: "low" } });
  }
  return askOpenAI(content);
}

// ---- Google ----

function geminiModel(): string {
  return process.env.GEMINI_ANALYSIS_MODEL ?? "gemini-4-hydrogen";
}

const geminiPhotos = (photos: Photo[]) => photos.map((p) => ({ inlineData: { mimeType: p.mime, data: p.data.toString("base64") } }));

async function videoViaGemini(video: Buffer, mime: string, brief: Brief): Promise<Breakdown> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  // Small videos travel inside the request; larger ones are uploaded first.
  let videoPart;
  let uploaded: string | undefined;
  if (video.length < 14 * 1024 * 1024) {
    videoPart = { inlineData: { mimeType: mime, data: video.toString("base64") }, videoMetadata: { fps: 2 } };
  } else {
    const up = await ai.files.upload({ file: new Blob([new Uint8Array(video)], { type: mime }), config: { mimeType: mime } });
    uploaded = up.name;
    let file = await ai.files.get({ name: up.name! });
    while (file.state === "PROCESSING") {
      await new Promise((r) => setTimeout(r, 3000));
      file = await ai.files.get({ name: up.name! });
    }
    if (file.state === "FAILED") throw new Error("Google could not read this video.");
    videoPart = { ...createPartFromUri(file.uri!, file.mimeType!), videoMetadata: { fps: 2 } };
  }

  try {
    const res = await ai.models.generateContent({
      model: geminiModel(),
      contents: [
        {
          role: "user",
          parts: [
            videoPart,
            {
              text:
                "The video is a short ad we want to recreate for a different business. Any images after it are photos of our product.\n" +
                `${VIDEO_TASK}\n\n${briefText(brief)}`,
            },
            ...geminiPhotos(brief.photos),
          ],
        },
      ],
      config: { responseMimeType: "application/json", responseJsonSchema: SCHEMA },
    });
    return parse(res.text);
  } finally {
    if (uploaded) await ai.files.delete({ name: uploaded }).catch(() => {});
  }
}

// ---- Entry points ----

/** Break a reference video into shots and write our version of each. */
export async function breakdownVideo(video: Buffer, mime: string, brief: Brief): Promise<Breakdown> {
  const via = analysisVia();
  if (via === "gemini") return videoViaGemini(video, mime, brief);
  if (via === "openai") return videoViaOpenAI(video, brief);
  return demoFromVideo(video, brief);
}

/** Write a storyboard from an idea, with no reference video. */
export async function breakdownIdea(brief: Brief): Promise<Breakdown> {
  const via = analysisVia();
  const ask = `${IDEA_TASK}\n\nThe idea: ${brief.idea || "(none given, propose one)"}\n${briefText(brief)}`;
  if (via === "openai") return askOpenAI([{ type: "text", text: ask }, ...photoParts(brief.photos)]);
  if (via === "gemini") {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const res = await ai.models.generateContent({
      model: geminiModel(),
      contents: [{ role: "user", parts: [{ text: ask }, ...geminiPhotos(brief.photos)] }],
      config: { responseMimeType: "application/json", responseJsonSchema: SCHEMA },
    });
    return parse(res.text);
  }
  return demoFromIdea(brief);
}

// ---- Fallback with no key ----

const DEMO_NOTE = "This is a stand-in shot list, because no Google or OpenAI key is connected. Add one to get a real shot-by-shot read.";

async function demoFromVideo(video: Buffer, brief: Brief): Promise<Breakdown> {
  const total = (await videoDuration(video)) || 12;
  const count = Math.min(8, Math.max(2, Math.round(total / 4)));
  const each = total / count;
  const name = brief.product_name || "your product";
  return {
    summary: DEMO_NOTE,
    demo: true,
    title: "",
    product_name: brief.product_name,
    product_notes: brief.product_notes,
    shots: Array.from({ length: count }, (_, i) => ({
      start: i * each,
      duration: round(each),
      original: `Shot ${i + 1} of the reference video (see the still).`,
      shot: `Same framing and setting as the reference still, showing ${name}.`,
      motion: "Slow push-in.",
      on_screen_text: "",
    })),
  };
}

function demoFromIdea(brief: Brief): Breakdown {
  const name = brief.product_name || "your product";
  const rows: [string, string, string][] = [
    [`A striking close-up that sets up the idea: ${brief.idea || name}.`, "Quick push-in.", ""],
    [`${name} shown clearly in a clean, well-lit setting.`, "Slow orbit to the right.", name],
    [`${name} in use by a person, in the place it belongs.`, "Handheld follow.", ""],
    [`${name} centred, with room for the offer text.`, "Locked off.", "Order today"],
  ];
  return {
    summary: DEMO_NOTE,
    demo: true,
    title: "",
    product_name: brief.product_name,
    product_notes: brief.product_notes,
    shots: rows.map(([shot, motion, text], i) => ({ start: i * 4, duration: 4, original: "", shot, motion, on_screen_text: text })),
  };
}
