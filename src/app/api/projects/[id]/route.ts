import { NotFound, route } from "@/lib/http";
import { catalog } from "@/lib/account";
import { finalResolution, videoModel } from "@/lib/models";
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
  // Moving between folders and brands in the library. null takes it out.
  if (body.folder_id === null || (typeof body.folder_id === "string" && /^[0-9a-f-]{36}$/.test(body.folder_id))) patch.folder_id = body.folder_id;
  if (body.brand_id === null || (typeof body.brand_id === "string" && /^[0-9a-f-]{36}$/.test(body.brand_id))) patch.brand_id = body.brand_id;
  if (body.frame_model && catalog().image.some((m) => m.id === body.frame_model)) patch.frame_model = body.frame_model;
  if (body.draft_model && catalog().video.some((m) => m.id === body.draft_model)) patch.draft_model = body.draft_model;
  if (body.final_model && catalog().video.some((m) => m.id === body.final_model)) patch.final_model = body.final_model;
  if (patch.final_model || body.final_resolution) {
    const model = videoModel(patch.final_model ?? current.final_model, catalog().video);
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
