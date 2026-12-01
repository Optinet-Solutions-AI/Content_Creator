import { NotFound, route } from "@/lib/http";
import { loadState } from "@/lib/pipeline";
import type { AssetStatus, Scene } from "@/lib/types";

type P = { id: string };

export const PATCH = route<P>(async ({ store, params, req }) => {
  const body = (await req.json()) as Partial<Scene> & { approve?: "frame" | "draft" | "final"; approved?: boolean };
  const scene = await store.get<Scene>("scenes", params.id);
  if (!scene) throw new NotFound("That shot");
  const patch: Partial<Scene> = {};
  for (const k of ["shot", "motion", "on_screen_text"] as const) {
    if (typeof body[k] === "string") patch[k] = body[k];
  }
  if (typeof body.duration === "number" && body.duration >= 1 && body.duration <= 30) {
    patch.duration = Math.round(body.duration * 2) / 2;
  }
  if (body.approve) {
    const key = `${body.approve}_status` as const;
    const has = scene[`${body.approve}_path`];
    if (has && scene[key] !== "working") patch[key] = (body.approved === false ? "ready" : "approved") as AssetStatus;
  }
  await store.update<Scene>("scenes", scene.id, patch);
  return (await loadState(store, scene.project_id))!;
});

export const DELETE = route<P>(async ({ store, params }) => {
  const scene = await store.get<Scene>("scenes", params.id);
  if (!scene) throw new NotFound("That shot");
  await store.remove("scenes", scene.id);
  return (await loadState(store, scene.project_id))!;
});
