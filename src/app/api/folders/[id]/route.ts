import type { Store } from "@/lib/store";
import { NotFound, route } from "@/lib/http";
import type { Folder, Project } from "@/lib/types";

async function own(store: Store, owner: string, id: string): Promise<Folder> {
  const folder = await store.get<Folder>("folders", id);
  if (!folder || folder.owner !== owner) throw new NotFound("That folder");
  return folder;
}

export const PATCH = route<{ id: string }>(async ({ store, owner, params, req }) => {
  await own(store, owner, params.id);
  const name = ((await req.json()) as { name?: string }).name?.trim().slice(0, 60);
  if (!name) throw new Error("Type a name for the folder.");
  return store.update<Folder>("folders", params.id, { name });
});

/** Delete a folder. What was in it stays in the library, outside any folder. */
export const DELETE = route<{ id: string }>(async ({ store, owner, params }) => {
  await own(store, owner, params.id);
  for (const p of await store.list<Project>("projects", { owner }, "created_at")) {
    if (p.folder_id === params.id) await store.update<Project>("projects", p.id, { folder_id: null });
  }
  await store.remove("folders", params.id);
  return { ok: true };
});
