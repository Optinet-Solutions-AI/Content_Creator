// The AI services a key can be added for, on the API keys page. Safe to import from browser code.

export type SourceType = "kling" | "byteplus" | "sand" | "gemini" | "openai" | "fal" | "ark";

export interface SourceInfo {
  type: SourceType;
  name: string;
  /** What it makes here. */
  makes: ("video" | "image" | "text")[];
  /** The server setting that holds its key when none is added in the app. */
  env: string;
  /** The server setting for its address, and the address used when neither is set. */
  baseEnv?: string;
  defaultBase?: string;
  /** Where to get a key. */
  keyUrl: string;
  help: string;
  /** Several can be added, each with its own name and address. */
  multiple?: boolean;
}

export const SOURCES: SourceInfo[] = [
  {
    type: "kling",
    name: "Kling",
    makes: ["video"],
    env: "KLING_API_KEY",
    baseEnv: "KLING_BASE_URL",
    defaultBase: "https://api-singapore.klingai.com",
    keyUrl: "https://app.klingai.com/global/dev",
    help: "Kling 4.0, 4.0 Flash and 3.0 clips.",
  },
  {
    type: "byteplus",
    name: "BytePlus ModelArk",
    makes: ["video"],
    env: "ARK_API_KEY",
    baseEnv: "ARK_BASE_URL",
    defaultBase: "https://ark.ap-southeast.bytepluses.com/api/v3",
    keyUrl: "https://console.byteplus.com/ark",
    help: "Seedance 2.0 and 2.0 Mini clips.",
  },
  {
    type: "sand",
    name: "Sand AI",
    makes: ["video"],
    env: "SAND_API_KEY",
    baseEnv: "SAND_BASE_URL",
    defaultBase: "https://api.sand.ai/compatible/ark/api/v3",
    keyUrl: "https://platform.sand.ai",
    help: "Magi 2 clips.",
  },
  {
    type: "gemini",
    name: "Google AI Studio",
    makes: ["image", "text"],
    env: "GEMINI_API_KEY",
    keyUrl: "https://aistudio.google.com/apikey",
    help: "Nano Banana images, and reading reference videos.",
  },
  {
    type: "openai",
    name: "OpenAI",
    makes: ["image", "text"],
    env: "OPENAI_API_KEY",
    keyUrl: "https://platform.openai.com/api-keys",
    help: "GPT Image, reading websites, captions and the quality check.",
  },
  {
    type: "fal",
    name: "fal.ai",
    makes: ["video", "image"],
    env: "FAL_KEY",
    defaultBase: "https://queue.fal.run",
    keyUrl: "https://fal.ai/dashboard/keys",
    help: "Hundreds of image and video models (Veo, Kling, Wan, Flux and more) on one key. Add each model you want on the Models page.",
  },
  {
    type: "ark",
    name: "Other Seedance-style API",
    makes: ["video"],
    env: "",
    keyUrl: "",
    help: "Any service that copies the BytePlus ModelArk video task API. Give it a name and its address.",
    multiple: true,
  },
];

export const sourceInfo = (type: string) => SOURCES.find((s) => s.type === type);

/** A source as the browser sees it. The key itself never leaves the server. */
export interface SourceView {
  id: string;
  provider: SourceType;
  name: string;
  base_url: string;
  key_hint: string;
  created_at: string;
}

export interface Integration extends SourceView {
  owner: string;
  key_enc: string;
}
