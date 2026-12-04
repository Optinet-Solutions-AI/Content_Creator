import { catalog } from "@/lib/account";
import { route } from "@/lib/http";
import type { Activity, Brand, Job, Project } from "@/lib/types";

const STEP: Record<Job["kind"], string> = { analysis: "Storyboard", frame: "Frame", draft: "Draft clip", final: "Final clip", join: "Joining clips" };

/**
 * Everything that happened, newest first: what people did (activity) and every AI call
 * (jobs) with its model, cost and any error.
 */
export const GET = route(async ({ store, owner }) => {
  const [activity, jobs, projects, brands] = await Promise.all([
    store.list<Activity>("activity", { owner }, "at", false),
    store.list<Job>("jobs", { owner }, "created_at", false),
    store.list<Project>("projects", { owner }, "created_at", false),
    store.list<Brand>("brands", { owner }, "name"),
  ]);
  const project = new Map(projects.map((p) => [p.id, p]));
  const brandName = new Map(brands.map((b) => [b.id, b.name || b.website]));
  const { video, image } = catalog();
  const modelName = (id: string) => video.find((m) => m.id === id)?.name ?? image.find((m) => m.id === id)?.name ?? id;

  return {
    brands: brands.map((b) => ({ id: b.id, name: b.name || b.website })),
    activity: activity.slice(0, 1000).map((a) => {
      const p = a.project_id ? project.get(a.project_id) : undefined;
      const brand = a.brand_id ?? p?.brand_id ?? null;
      return { id: a.id, at: a.at, kind: a.kind, text: a.text, project_id: a.project_id, post_id: a.post_id, brand_id: brand, brand: brand ? (brandName.get(brand) ?? null) : null };
    }),
    jobs: jobs.slice(0, 1000).map((j) => {
      const p = project.get(j.project_id);
      const brand = p?.brand_id ?? null;
      return {
        id: j.id,
        at: j.created_at,
        updated_at: j.updated_at,
        step: STEP[j.kind] ?? j.kind,
        model: modelName(j.model),
        status: j.status,
        cost: j.cost,
        error: j.error,
        project_id: j.project_id,
        project: p?.title ?? "Deleted",
        brand_id: brand,
        brand: brand ? (brandName.get(brand) ?? null) : null,
      };
    }),
  };
});
