import { logActivity } from "@/lib/activity";
import { NotFound, route } from "@/lib/http";
import { loadState } from "@/lib/pipeline";
import type { Project, Scene } from "@/lib/types";

/** Pick one version of an image post as the finished image. Picking another replaces it. */
export const POST = route<{ id: string }>(async ({ store, params, req }) => {
  const { scene_id } = (await req.json()) as { scene_id?: string };
  const project = await store.get<Project>("projects", params.id);
  if (!project) throw new NotFound("That image post");
  if (project.kind !== "image") throw new Error("Only image posts have versions to pick from.");
  const scene = scene_id ? await store.get<Scene>("scenes", scene_id) : null;
  if (!scene || scene.project_id !== project.id) throw new NotFound("That version");
  if (!scene.frame_path || scene.frame_status === "working") throw new Error("That version has no finished image yet.");
  await store.update<Project>("projects", project.id, { final_path: scene.frame_path, stage: "final" });
  for (const s of await store.list<Scene>("scenes", { project_id: project.id }, "idx")) {
    if (s.frame_path) await store.update<Scene>("scenes", s.id, { frame_status: s.id === scene.id ? "approved" : "ready" });
  }
  await logActivity(store, project.owner, "image", `Picked version ${scene.idx + 1} of "${project.title}"`, { project_id: project.id });
  return (await loadState(store, project.id))!;
});
