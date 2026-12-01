import { NotFound, route } from "@/lib/http";
import { IMAGE_MODELS, VIDEO_MODELS, finalResolution, videoModel } from "@/lib/models";
import { advance, loadState } from "@/lib/pipeline";
import { STAGES, type Project } from "@/lib/types";

type P = { id: string };

export const GET = route<P>(async ({ store, params }) => {
  let state = await loadState(store, params.id);
  if (!state) throw new NotFound("That video");
  // Each read also collects any clips that finished since the last one.
  if (await advance(store, state)) state = (await loadState(store, params.id))!;
  return state;
});

export const PATCH = route<P>(async ({ store, params, req }) => {
  const body = (await req.json()) as Partial<Project>;
  const current = await store.get<Project>("projects", params.id);
  if (!current) throw new NotFound("That video");
  const patch: Partial<Project> = {};
  for (const k of ["title", "product_name", "product_notes", "changes"] as const) {
    if (typeof body[k] === "string") patch[k] = body[k];
  }
  if (body.stage && STAGES.includes(body.stage)) patch.stage = body.stage;
  if (body.frame_model && IMAGE_MODELS.some((m) => m.id === body.frame_model)) patch.frame_model = body.frame_model;
  if (body.draft_model && VIDEO_MODELS.some((m) => m.id === body.draft_model)) patch.draft_model = body.draft_model;
  if (body.final_model && VIDEO_MODELS.some((m) => m.id === body.final_model)) patch.final_model = body.final_model;
  if (patch.final_model || body.final_resolution) {
    const model = videoModel(patch.final_model ?? current.final_model);
    patch.final_resolution = finalResolution(model, body.final_resolution ?? current.final_resolution);
  }
  await store.update<Project>("projects", params.id, patch);
  return (await loadState(store, params.id))!;
});

export const DELETE = route<P>(async ({ store, owner, params }) => {
  if (!(await store.get<Project>("projects", params.id))) throw new NotFound("That video");
  await store.remove("projects", params.id);
  await store.removeFolder(`${owner}/${params.id}`);
  return { ok: true };
});
