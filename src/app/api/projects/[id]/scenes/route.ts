import { NotFound, route } from "@/lib/http";
import { loadState } from "@/lib/pipeline";
import type { Project, Scene } from "@/lib/types";

/** Add an empty shot at the end. */
export const POST = route<{ id: string }>(async ({ store, params }) => {
  const project = await store.get<Project>("projects", params.id);
  if (!project) throw new NotFound("That video");
  const scenes = await store.list<Scene>("scenes", { project_id: project.id }, "idx");
  await store.insert<Scene>("scenes", {
    id: crypto.randomUUID(),
    owner: project.owner,
    project_id: project.id,
    idx: scenes.length ? scenes[scenes.length - 1].idx + 1 : 0,
    duration: 4,
    original: "",
    shot: "",
    motion: "",
    on_screen_text: "",
    ref_path: null,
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
