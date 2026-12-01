import { NotFound, route } from "@/lib/http";
import { loadState, startClip } from "@/lib/pipeline";
import type { Project, Scene } from "@/lib/types";

export const maxDuration = 300;

/** Start this shot's clip at draft or final quality. */
export const POST = route<{ id: string }>(async ({ store, params, req }) => {
  const { stage } = (await req.json()) as { stage: "draft" | "final" };
  if (stage !== "draft" && stage !== "final") throw new Error("Stage must be draft or final.");
  const scene = await store.get<Scene>("scenes", params.id);
  if (!scene) throw new NotFound("That shot");
  const project = (await store.get<Project>("projects", scene.project_id))!;
  await startClip(store, project, scene, stage);
  return (await loadState(store, project.id))!;
});
