import { logActivity } from "@/lib/activity";
import { NotFound, route } from "@/lib/http";
import { brandBrief } from "@/lib/providers/brand";
import { checkQuality } from "@/lib/providers/caption";
import type { Brand, Campaign, Post, Project } from "@/lib/types";

/** Ask AI to score a post before it is approved. Saves the score and notes on the post. */
export const POST = route<{ id: string }>(async ({ store, owner, params }) => {
  const post = await store.get<Post>("posts", params.id);
  if (!post) throw new NotFound("That post");
  const [project, campaign, brands] = await Promise.all([
    post.project_id ? store.get<Project>("projects", post.project_id) : null,
    post.campaign_id ? store.get<Campaign>("campaigns", post.campaign_id) : null,
    store.list<Brand>("brands", { owner }, "updated_at").catch(() => [] as Brand[]),
  ]);
  const result = await checkQuality({
    caption: post.caption,
    platforms: post.platforms,
    when: new Date(post.scheduled_at).toUTCString(),
    brand: brandBrief(brands[0] ?? null),
    video: project ? [project.title, project.product_name, project.product_notes, project.summary_is_demo ? "" : project.summary].filter(Boolean).join(". ") : "",
    goal: campaign?.goal ?? "",
  });
  const updated = await store.update<Post>("posts", post.id, { quality_score: result.score, quality_notes: result.notes });
  await logActivity(store, owner, "quality", `Quality check scored ${result.score} out of 10`, { project_id: post.project_id, post_id: post.id });
  return updated;
});
