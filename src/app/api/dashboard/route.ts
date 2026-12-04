import { route } from "@/lib/http";
import { fileUrl } from "@/lib/store";
import type { Activity, Brand, Job, Post, Project, Scene } from "@/lib/types";

/** Everything the Dashboard shows, across all brands: counts, spend, recent work, the week's posts and what needs attention. */
export const GET = route(async ({ store, owner }) => {
  const [brands, projects, jobs, posts, activity] = await Promise.all([
    store.list<Brand>("brands", { owner }, "updated_at", false),
    store.list<Project>("projects", { owner }, "created_at", false),
    store.list<Job>("jobs", { owner }, "created_at", false),
    store.list<Post>("posts", { owner }, "scheduled_at"),
    store.list<Activity>("activity", { owner }, "at", false),
  ]);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString();
  const weekAhead = new Date(now.getTime() + 7 * 86400000).toISOString();
  const brandName = new Map(brands.map((b) => [b.id, b.name || b.website || "Unnamed brand"]));

  let spentMonth = 0;
  let spentToday = 0;
  for (const j of jobs) {
    if (j.status !== "succeeded") continue;
    if (j.created_at.startsWith(month)) spentMonth += Number(j.cost);
    if (j.created_at.startsWith(today)) spentToday += Number(j.cost);
  }
  const spentByBrand = new Map<string, number>();
  const projectBrand = new Map(projects.map((p) => [p.id, p.brand_id ?? null]));
  for (const j of jobs) {
    if (j.status !== "succeeded" || !j.created_at.startsWith(month)) continue;
    const b = projectBrand.get(j.project_id);
    if (b) spentByBrand.set(b, (spentByBrand.get(b) ?? 0) + Number(j.cost));
  }

  const recent = await Promise.all(
    projects.slice(0, 8).map(async (p) => {
      const scenes = await store.list<Scene>("scenes", { project_id: p.id }, "idx");
      const cover = (p.kind === "image" ? p.final_path : null) ?? scenes.find((s) => s.frame_path)?.frame_path ?? scenes.find((s) => s.ref_path)?.ref_path ?? null;
      return {
        id: p.id,
        title: p.title,
        kind: p.kind ?? "video",
        done: Boolean(p.final_path),
        cover: fileUrl(cover),
        created_at: p.created_at,
        brand: p.brand_id ? (brandName.get(p.brand_id) ?? null) : null,
      };
    }),
  );

  const running = jobs.filter((j) => j.status === "running" || j.status === "queued").length;
  const failed = jobs.filter((j) => j.status === "failed" && j.created_at >= weekAgo);

  return {
    totals: {
      brands: brands.length,
      videos: projects.filter((p) => (p.kind ?? "video") === "video" && p.final_path).length,
      images: projects.filter((p) => p.kind === "image" && p.final_path).length,
      inProgress: projects.filter((p) => !p.final_path).length,
      running,
      spentMonth,
      spentToday,
    },
    brands: brands.map((b) => {
      const made = projects.filter((p) => p.brand_id === b.id);
      return {
        id: b.id,
        name: b.name || b.website || "Unnamed brand",
        logo: fileUrl(b.logo_path),
        colors: b.colors ?? [],
        products: b.catalog?.length ?? 0,
        videos: made.filter((p) => (p.kind ?? "video") === "video").length,
        images: made.filter((p) => p.kind === "image").length,
        spent: spentByBrand.get(b.id) ?? 0,
        ready: Boolean(b.name && b.catalog?.length),
      };
    }),
    recent,
    week: posts
      .filter((p) => p.status !== "skipped" && p.scheduled_at >= now.toISOString() && p.scheduled_at <= weekAhead)
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        at: p.scheduled_at,
        status: p.status,
        platforms: p.platforms,
        title: p.project_id ? (projects.find((x) => x.id === p.project_id)?.title ?? p.caption.slice(0, 60)) : p.caption.slice(0, 60) || "Post",
        brand: p.project_id ? (brandName.get(projectBrand.get(p.project_id) ?? "") ?? null) : null,
      })),
    attention: {
      drafts: posts.filter((p) => p.status === "draft" && p.scheduled_at >= now.toISOString()).length,
      failed: failed.length,
      setup: brands.filter((b) => !(b.name && b.catalog?.length)).length,
    },
    activity: activity.slice(0, 8).map((a) => ({
      id: a.id,
      at: a.at,
      text: a.text,
      project_id: a.project_id,
      brand: a.brand_id ? (brandName.get(a.brand_id) ?? null) : a.project_id ? (brandName.get(projectBrand.get(a.project_id) ?? "") ?? null) : null,
    })),
  };
});
