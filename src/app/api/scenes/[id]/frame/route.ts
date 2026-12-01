import { NotFound, route } from "@/lib/http";
import { loadState, makeFrame } from "@/lib/pipeline";
import type { Project, Scene } from "@/lib/types";

export const maxDuration = 300;

/** Make this shot's frame, or redo it. A note edits the current frame; no note starts over. */
export const POST = route<{ id: string }>(async ({ store, params, req }) => {
  const { note } = (await req.json().catch(() => ({}))) as { note?: string };
  const scene = await store.get<Scene>("scenes", params.id);
  if (!scene) throw new NotFound("That shot");
  const project = (await store.get<Project>("projects", scene.project_id))!;
  if (!scene.shot.trim()) throw new Error(`Shot ${scene.idx + 1} has no description to make a frame from.`);
  await makeFrame(store, project, scene, note?.trim() || undefined);
  return (await loadState(store, project.id))!;
});
