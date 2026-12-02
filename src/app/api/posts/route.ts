import { checkReady, cleanPost } from "@/lib/calendar";
import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import { fileUrl } from "@/lib/store";
import type { Post, PostRow, Project, Scene } from "@/lib/types";

export const GET = route(async ({ store, owner }): Promise<PostRow[]> => {
  const posts = await store.list<Post>("posts", { owner }, "scheduled_at");
  const ids = [...new Set(posts.map((p) => p.project_id).filter((id): id is string => Boolean(id)))];
  const projects = new Map<string, PostRow["project"]>();
  await Promise.all(
    ids.map(async (id) => {
      const project = await store.get<Project>("projects", id);
      if (!project) return;
      const scenes = await store.list<Scene>("scenes", { project_id: id }, "idx");
      const cover = (project.kind === "image" ? project.final_path : null) ?? scenes.find((s) => s.frame_path)?.frame_path ?? scenes.find((s) => s.ref_path)?.ref_path ?? null;
      projects.set(id, { id, title: project.title, cover: fileUrl(cover), video: fileUrl(project.final_path), kind: project.kind ?? "video" });
    }),
  );
  return posts.map((p) => ({ ...p, project: p.project_id ? (projects.get(p.project_id) ?? null) : null }));
});

/** Create one post, or several at once (a campaign plan) when the body is a list. */
export const POST = route(async ({ store, owner, req }) => {
  const body = (await req.json()) as Partial<Post> | Partial<Post>[];
  const many = Array.isArray(body);
  const created: Post[] = [];
  for (const item of (many ? body : [body]).slice(0, 200)) {
    const clean = await cleanPost(store, item);
    if (!clean.scheduled_at) throw new Error("Pick a date and time for the post.");
    const post: Post = {
      id: crypto.randomUUID(),
      owner,
      campaign_id: clean.campaign_id ?? null,
      project_id: clean.project_id ?? null,
      caption: clean.caption ?? "",
      platforms: clean.platforms ?? [],
      scheduled_at: clean.scheduled_at,
      status: clean.status ?? "draft",
      quality_score: null,
      quality_notes: "",
      created_at: new Date().toISOString(),
    };
    checkReady(post);
    created.push(await store.insert<Post>("posts", post));
  }
  if (created.length) {
    const when = new Date(created[0].scheduled_at).toUTCString().slice(0, 16);
    await logActivity(
      store,
      owner,
      "post",
      many ? `Added ${created.length} posts to the calendar` : `Added a post for ${when}`,
      { project_id: created[0].project_id, post_id: many ? null : created[0].id },
    );
  }
  return many ? created : created[0];
});
