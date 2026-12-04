export type Stage = "breakdown" | "frames" | "draft" | "final";
export const STAGES: Stage[] = ["breakdown", "frames", "draft", "final"];

/** none: not made yet. working: being made. ready: made, waiting for a look. approved: signed off. */
export type AssetStatus = "none" | "working" | "ready" | "approved" | "failed";

export interface Project {
  id: string;
  owner: string;
  title: string;
  /** copy: recreate a reference video. idea: start from a written idea. */
  mode: "copy" | "idea";
  /**
   * What is being made. Missing on rows saved before image posts existed, which are videos.
   * An image post's versions are its scenes; the chosen one becomes final_path.
   */
  kind?: "video" | "image";
  /** Shape of an image post. Videos are always 9:16. */
  aspect?: "9:16" | "4:5" | "1:1";
  idea: string;
  source_path: string | null;
  product_name: string;
  product_notes: string;
  product_paths: string[];
  logo_path: string | null;
  /** What the user wants different from the reference, in their words. */
  changes: string;
  summary: string;
  /** True when the breakdown came from the built-in fallback, not an AI model. */
  summary_is_demo: boolean;
  stage: Stage;
  frame_model: string;
  draft_model: string;
  final_model: string;
  final_resolution: string;
  final_path: string | null;
  error: string | null;
  created_at: string;
  /** The brand it was made for. Missing on rows saved before several brands existed. */
  brand_id?: string | null;
  /** The library folder it is in, or none. */
  folder_id?: string | null;
}

export interface Folder {
  id: string;
  owner: string;
  brand_id: string | null;
  name: string;
  created_at: string;
}

export interface Scene {
  id: string;
  owner: string;
  project_id: string;
  idx: number;
  /** Seconds this shot lasts in the finished video. */
  duration: number;
  /** What the reference video shows in this shot (read-only context). */
  original: string;
  /** What our version shows. This drives the frame. */
  shot: string;
  /** Camera and subject movement. This drives the clip. */
  motion: string;
  on_screen_text: string;
  /** Still pulled from the reference video for this shot. */
  ref_path: string | null;
  frame_path: string | null;
  frame_status: AssetStatus;
  draft_path: string | null;
  draft_status: AssetStatus;
  final_path: string | null;
  final_status: AssetStatus;
  error: string | null;
}

export type JobKind = "analysis" | "frame" | "draft" | "final" | "join";

export interface Job {
  id: string;
  owner: string;
  project_id: string;
  scene_id: string | null;
  kind: JobKind;
  model: string;
  resolution: string | null;
  /** queued jobs for the "mac-mini" model wait here until the Mac worker picks them up. */
  status: "queued" | "running" | "succeeded" | "failed";
  task_id: string | null;
  /** US dollars, estimated from the published per-second or per-image price. */
  cost: number;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectState {
  project: Project;
  scenes: Scene[];
  jobs: Job[];
}

export const PLATFORMS = ["instagram", "facebook", "tiktok", "linkedin"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_NAME: Record<Platform, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn" };
export const PLATFORM_SHORT: Record<Platform, string> = { instagram: "IG", facebook: "FB", tiktok: "TT", linkedin: "IN" };

/** A named stretch of posting with a goal, shown as one colour on the calendar. */
export interface Campaign {
  id: string;
  owner: string;
  name: string;
  goal: string;
  /** YYYY-MM-DD, inclusive. */
  starts_on: string;
  ends_on: string;
  color: string;
  platforms: Platform[];
  created_at: string;
}

/**
 * One post on the calendar. Posting to the platforms is not connected yet:
 * "scheduled" means planned and approved, and someone marks it "posted" by hand.
 */
export interface Post {
  id: string;
  owner: string;
  campaign_id: string | null;
  project_id: string | null;
  caption: string;
  platforms: Platform[];
  scheduled_at: string;
  status: "draft" | "scheduled" | "posted" | "skipped";
  /** 0 to 10 from the AI quality check, or null when not checked. */
  quality_score: number | null;
  quality_notes: string;
  created_at: string;
}

/** One thing the business sells, with photos taken from its website. Videos and images are made about these. */
export interface CatalogItem {
  id: string;
  name: string;
  description: string;
  /** Stored file paths of its photos. */
  images: string[];
}

/** The business the content is for. One per user. */
export interface Brand {
  /** Missing on rows saved before the catalog existed. */
  catalog?: CatalogItem[];
  id: string;
  owner: string;
  name: string;
  website: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  linkedin: string;
  what_they_sell: string;
  products: string;
  audience: string;
  tone: string;
  market: string;
  industry: string;
  /** What sets it apart from the others. */
  differentiator: string;
  /** Words and phrases the brand likes to use, and ones it never uses. */
  words_use: string;
  words_avoid: string;
  competitors: string;
  colors: string[];
  logo_path: string | null;
  updated_at: string;
}

export interface Activity {
  id: string;
  owner: string;
  at: string;
  kind: string;
  text: string;
  project_id: string | null;
  post_id: string | null;
  brand_id?: string | null;
}

export interface PostRow extends Post {
  /** video is the finished file: an MP4 for a video, a JPEG for an image post. */
  project: { id: string; title: string; cover: string | null; video: string | null; kind: "video" | "image" } | null;
}

export interface CampaignRow extends Campaign {
  posts: number;
}

export interface Connections {
  /** Which provider keys are set on the server. */
  kling: boolean;
  byteplus: boolean;
  sand: boolean;
  gemini: boolean;
  openai: boolean;
  macMini: boolean;
  /** Facebook and Instagram connecting is set up (Meta app id and secret on the server). */
  meta: boolean;
  fal: boolean;
  /** Which sources have a key, by type (kling, openai...) and by id for added ones. */
  sources: Record<string, boolean>;
  /** This account's models: built in, edited and added. */
  models: { video: import("./models").VideoModel[]; image: import("./models").ImageModel[] };
  /** "supabase" when the database is connected, "local" when running on local files. */
  storage: "supabase" | "local";
  /** The signed-in user. Files are stored under a folder with this name. */
  userId?: string;
}

export interface Insights {
  /** Spend per day for the last 30 days, oldest first. Days are UTC dates. */
  daily: { day: string; amount: number }[];
  spent30: number;
  spentAll: number;
  byStep: { step: string; amount: number; count: number }[];
  byModel: { model: string; amount: number; count: number }[];
  videos: { started: number; finished: number };
  posts: { draft: number; scheduled: number; posted: number; skipped: number; nextWeek: number };
  byPlatform: { platform: string; posts: number }[];
  byCampaign: { name: string; color: string; posts: number; posted: number }[];
}

/** A connected Facebook Page or Instagram account. The token never leaves the server. */
export interface SocialAccount {
  id: string;
  owner: string;
  platform: Platform;
  external_id: string;
  name: string;
  username: string;
  picture: string;
  page_id: string | null;
  token_enc: string;
  status: "connected" | "expired";
  connected_at: string;
}

export type SocialAccountView = Omit<SocialAccount, "token_enc" | "owner">;
