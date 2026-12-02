import { checkReady, cleanPost } from "@/lib/calendar";
import { logActivity } from "@/lib/activity";
import { NotFound, route } from "@/lib/http";
import type { Post } from "@/lib/types";

type P = { id: string };

export const PATCH = route<P>(async ({ store, params, req }) => {
  const current = await store.get<Post>("posts", params.id);
  if (!current) throw new NotFound("That post");
  const patch = await cleanPost(store, (await req.json()) as Partial<Post>);
  checkReady({ ...current, ...patch });
  const updated = await store.update<Post>("posts", params.id, patch);
  if (patch.status && patch.status !== current.status) {
    const verb = { draft: "Moved back to draft", scheduled: "Approved and scheduled", posted: "Marked as posted", skipped: "Skipped" }[patch.status];
    await logActivity(store, current.owner, "post", `${verb}: post for ${new Date(updated.scheduled_at).toUTCString().slice(0, 16)}`, {
      project_id: updated.project_id,
      post_id: updated.id,
    });
  } else if (patch.caption !== undefined && patch.caption !== current.caption) {
    await logActivity(store, current.owner, "post", "Caption changed", { project_id: updated.project_id, post_id: updated.id });
  }
  return updated;
});

export const DELETE = route<P>(async ({ store, params }) => {
  if (!(await store.get<Post>("posts", params.id))) throw new NotFound("That post");
  await store.remove("posts", params.id);
  return { ok: true };
});
