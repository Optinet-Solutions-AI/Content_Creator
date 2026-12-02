import { route } from "@/lib/http";
import { brandBrief } from "@/lib/providers/brand";
import { writeCaption } from "@/lib/providers/caption";
import type { Brand, Campaign, Project } from "@/lib/types";

/** Write a caption for a post from its video and campaign. Costs a fraction of a cent. */
export const POST = route(async ({ store, owner, req }) => {
  const body = (await req.json()) as { project_id?: string; campaign_id?: string; platforms?: string[]; note?: string };
  const project = body.project_id ? await store.get<Project>("projects", body.project_id) : null;
  const campaign = body.campaign_id ? await store.get<Campaign>("campaigns", body.campaign_id) : null;
  if (!project && !body.note?.trim()) throw new Error("Pick a video, or write a note about the post, so there is something to write about.");
  const brand = (await store.list<Brand>("brands", { owner }, "updated_at").catch(() => []))[0] ?? null;
  const caption = await writeCaption({
    brand: brandBrief(brand),
    title: project?.title ?? "",
    product_name: project?.product_name ?? "",
    product_notes: project?.product_notes ?? "",
    summary: project && !project.summary_is_demo ? project.summary : "",
    goal: campaign?.goal ?? "",
    platforms: Array.isArray(body.platforms) ? body.platforms.map(String) : [],
    note: body.note?.slice(0, 500) ?? "",
  });
  return { caption };
});
