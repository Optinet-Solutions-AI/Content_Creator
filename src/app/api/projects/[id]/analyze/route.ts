import { NotFound, route } from "@/lib/http";
import { loadState, runBreakdown } from "@/lib/pipeline";
import type { Project } from "@/lib/types";

export const maxDuration = 300;

export const POST = route<{ id: string }>(async ({ store, params }) => {
  const project = await store.get<Project>("projects", params.id);
  if (!project) throw new NotFound("That video");
  if (project.kind === "image") throw new Error("Image posts have no shot list to read.");
  await runBreakdown(store, project);
  return (await loadState(store, params.id))!;
});
