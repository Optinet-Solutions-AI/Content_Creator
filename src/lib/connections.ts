import "server-only";
import { catalog, secret, sourcesReady } from "./account";
import type { Connections } from "./types";
import { supabaseConfigured } from "./store";

/** Which outside services have a key, added in the app or set on this server. */
export function connections(): Connections {
  return {
    kling: Boolean(secret("kling")),
    byteplus: Boolean(secret("byteplus")),
    sand: Boolean(secret("sand")),
    gemini: Boolean(secret("gemini")),
    openai: Boolean(secret("openai")),
    fal: Boolean(secret("fal")),
    macMini: false,
    meta: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
    sources: sourcesReady(),
    models: catalog(),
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
