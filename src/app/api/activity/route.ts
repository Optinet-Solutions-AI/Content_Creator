import { route } from "@/lib/http";
import type { Activity } from "@/lib/types";

/** What happened, newest first. ?post_id= limits it to one post. */
export const GET = route(async ({ store, owner, req }) => {
  const postId = new URL(req.url).searchParams.get("post_id");
  const where: Record<string, string> = { owner };
  if (postId) where.post_id = postId;
  return (await store.list<Activity>("activity", where, "at", false)).slice(0, 300);
});
