import { route } from "@/lib/http";
import { readWebsite } from "@/lib/providers/brand";

export const maxDuration = 60;

/** Read a website and return what it says about the business. Nothing is saved here. */
export const POST = route(async ({ req }) => {
  const { url } = (await req.json()) as { url?: string };
  if (!url?.trim()) throw new Error("Type the website address first.");
  return readWebsite(url);
});
