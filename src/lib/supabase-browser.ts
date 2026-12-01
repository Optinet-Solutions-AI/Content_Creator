import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** A Supabase client for the browser, signed in as the current user. Null when Supabase is not connected. */
export function browserClient() {
  return url && key ? createBrowserClient(url, key) : null;
}

export const MEDIA_BUCKET = "media";
