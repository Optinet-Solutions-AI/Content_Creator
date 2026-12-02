import "server-only";
import type { Connections } from "./types";
import { supabaseConfigured } from "./store";

/** Which outside services have a key set on this server. */
export function connections(): Connections {
  return {
    kling: Boolean(process.env.KLING_API_KEY),
    byteplus: Boolean(process.env.ARK_API_KEY),
    sand: Boolean(process.env.SAND_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
    macMini: false,
    meta: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
    storage: supabaseConfigured() ? "supabase" : "local",
  };
}

/** Sensible starting models given what is connected. */
export function defaultModels(c: Connections = connections()) {
  return {
    frame_model: c.gemini ? "nano-banana" : c.openai ? "gpt-image" : "placeholder",
    draft_model: c.byteplus ? "seedance-2-mini" : c.kling ? "kling-4-flash" : "animatic",
    final_model: c.kling ? "kling-4" : c.byteplus ? "seedance-2" : c.sand ? "magi-2" : "animatic",
  };
}
