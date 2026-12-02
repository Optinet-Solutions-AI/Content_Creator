import { cleanCampaign } from "@/lib/calendar";
import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import type { Campaign, CampaignRow, Post } from "@/lib/types";

export const GET = route(async ({ store, owner }): Promise<CampaignRow[]> => {
  const [campaigns, posts] = await Promise.all([
    store.list<Campaign>("campaigns", { owner }, "starts_on", false),
    store.list<Post>("posts", { owner }, "scheduled_at"),
  ]);
  return campaigns.map((c) => ({ ...c, posts: posts.filter((p) => p.campaign_id === c.id).length }));
});

export const POST = route(async ({ store, owner, req }) => {
  const body = cleanCampaign((await req.json()) as Partial<Campaign>);
  if (!body.name) throw new Error("Give the campaign a name.");
  if (!body.starts_on || !body.ends_on) throw new Error("Pick a start and an end date.");
  if (body.ends_on < body.starts_on) throw new Error("The end date is before the start date.");
  const campaign = await store.insert<Campaign>("campaigns", {
    id: crypto.randomUUID(),
    owner,
    name: body.name,
    goal: body.goal ?? "",
    starts_on: body.starts_on,
    ends_on: body.ends_on,
    color: body.color ?? "#3b5bdb",
    platforms: body.platforms ?? [],
    created_at: new Date().toISOString(),
  });
  await logActivity(store, owner, "campaign", `Created the campaign "${campaign.name}"`);
  return campaign;
});
