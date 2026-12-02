import { NotFound, route } from "@/lib/http";
import { loadState } from "@/lib/pipeline";
import type { Project, Scene } from "@/lib/types";

/** Add an empty shot at the end. */
export const POST = route<{ id: string }>(async ({ store, params }) => {
  const project = await store.get<Project>("projects", params.id);
  if (!project) throw new NotFound("That video");
  const scenes = await store.list<Scene>("scenes", { project_id: project.id }, "idx");
  // A new version of an image post starts from the same brief, text and reference as the first.
  const like = project.kind === "image" ? scenes[0] : undefined;
  await store.insert<Scene>("scenes", {
    id: crypto.randomUUID(),
    owner: project.owner,
    project_id: project.id,
    idx: scenes.length ? scenes[scenes.length - 1].idx + 1 : 0,
    duration: like ? 0 : 4,
    original: "",
    shot: like?.shot ?? (project.kind === "image" ? project.idea : ""),
    motion: "",
    on_screen_text: like?.on_screen_text ?? "",
    ref_path: like?.ref_path ?? null,
    frame_path: null,
    frame_status: "none",
    draft_path: null,
    draft_status: "none",
    final_path: null,
    final_status: "none",
    error: null,
  });
  return (await loadState(store, params.id))!;
});
