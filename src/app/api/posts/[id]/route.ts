import { checkReady, cleanPost } from "@/lib/calendar";
import { NotFound, route } from "@/lib/http";
import type { Post } from "@/lib/types";

type P = { id: string };

export const PATCH = route<P>(async ({ store, params, req }) => {
  const current = await store.get<Post>("posts", params.id);
  if (!current) throw new NotFound("That post");
  const patch = await cleanPost(store, (await req.json()) as Partial<Post>);
  checkReady({ ...current, ...patch });
  return store.update<Post>("posts", params.id, patch);
});

export const DELETE = route<P>(async ({ store, params }) => {
  if (!(await store.get<Post>("posts", params.id))) throw new NotFound("That post");
  await store.remove("posts", params.id);
  return { ok: true };
});
