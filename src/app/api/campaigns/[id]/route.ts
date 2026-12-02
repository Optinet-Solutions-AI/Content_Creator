import { cleanCampaign } from "@/lib/calendar";
import { NotFound, route } from "@/lib/http";
import type { Campaign, Post } from "@/lib/types";

type P = { id: string };

export const PATCH = route<P>(async ({ store, params, req }) => {
  const current = await store.get<Campaign>("campaigns", params.id);
  if (!current) throw new NotFound("That campaign");
  const patch = cleanCampaign((await req.json()) as Partial<Campaign>);
  if ((patch.ends_on ?? current.ends_on) < (patch.starts_on ?? current.starts_on)) throw new Error("The end date is before the start date.");
  return store.update<Campaign>("campaigns", params.id, patch);
});

/** Deleting a campaign keeps its posts; they just no longer belong to a campaign. */
export const DELETE = route<P>(async ({ store, owner, params }) => {
  if (!(await store.get<Campaign>("campaigns", params.id))) throw new NotFound("That campaign");
  for (const post of await store.list<Post>("posts", { owner, campaign_id: params.id }, "scheduled_at")) {
    await store.update<Post>("posts", post.id, { campaign_id: null });
  }
  await store.remove("campaigns", params.id);
  return { ok: true };
});
