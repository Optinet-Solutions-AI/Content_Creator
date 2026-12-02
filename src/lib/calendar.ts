import "server-only";
import type { Store } from "./store";
import { PLATFORMS, type Campaign, type Platform, type Post } from "./types";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

function platforms(value: unknown): Platform[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return PLATFORMS.filter((p) => value.includes(p));
}

/** The editable fields of a campaign, checked. */
export function cleanCampaign(body: Partial<Campaign>): Partial<Campaign> {
  const out: Partial<Campaign> = {};
  if (typeof body.name === "string") out.name = body.name.trim().slice(0, 120);
  if (typeof body.goal === "string") out.goal = body.goal.trim().slice(0, 1000);
  if (typeof body.starts_on === "string" && DAY.test(body.starts_on)) out.starts_on = body.starts_on;
  if (typeof body.ends_on === "string" && DAY.test(body.ends_on)) out.ends_on = body.ends_on;
  if (typeof body.color === "string" && COLOR.test(body.color)) out.color = body.color;
  const p = platforms(body.platforms);
  if (p) out.platforms = p;
  return out;
}

/** The editable fields of a post, checked. Links to a video or campaign the user cannot see are dropped. */
export async function cleanPost(store: Store, body: Partial<Post>): Promise<Partial<Post>> {
  const out: Partial<Post> = {};
  if (typeof body.caption === "string") out.caption = body.caption.slice(0, 5000);
  const p = platforms(body.platforms);
  if (p) out.platforms = p;
  if (typeof body.scheduled_at === "string" && !Number.isNaN(Date.parse(body.scheduled_at))) {
    out.scheduled_at = new Date(body.scheduled_at).toISOString();
  }
  if (body.status === "draft" || body.status === "scheduled" || body.status === "posted" || body.status === "skipped") out.status = body.status;
  if (body.campaign_id !== undefined) {
    out.campaign_id = body.campaign_id && (await store.get("campaigns", body.campaign_id)) ? body.campaign_id : null;
  }
  if (body.project_id !== undefined) {
    out.project_id = body.project_id && (await store.get("projects", body.project_id)) ? body.project_id : null;
  }
  return out;
}

/** A post marked ready to go out must say where. */
export function checkReady(post: Partial<Post>): void {
  if ((post.status === "scheduled" || post.status === "posted") && !post.platforms?.length) throw new Error("Pick at least one platform before scheduling the post.");
}
