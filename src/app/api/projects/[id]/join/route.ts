import { NotFound, route } from "@/lib/http";
import { joinStage, loadState } from "@/lib/pipeline";
import type { Project } from "@/lib/types";

export const maxDuration = 300;

/** Join the final clips into the finished video. */
export const POST = route<{ id: string }>(async ({ store, params }) => {
  const state = await loadState(store, params.id);
  if (!state) throw new NotFound("That video");
  const final_path = await joinStage(store, state, "final");
  await store.update<Project>("projects", params.id, { final_path });
  return (await loadState(store, params.id))!;
});
