import { connections, defaultModels } from "@/lib/connections";
import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import { finalResolution, videoModel } from "@/lib/models";
import { UNTITLED } from "@/lib/pipeline";
import { fileUrl } from "@/lib/store";
import type { Job, Project, Scene } from "@/lib/types";

const MAX_VIDEO = 150 * 1024 * 1024;

function ext(name: string, fallback: string): string {
  const e = name.split(".").pop()?.toLowerCase() ?? "";
  return /^[a-z0-9]{2,4}$/.test(e) ? e : fallback;
}

/** Fetch a video from a direct link. Refuses addresses on this machine or the local network. */
async function download(link: string): Promise<{ data: Buffer; ext: string }> {
  const url = new URL(link);
  const host = url.hostname;
  if (url.protocol !== "https:" || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(host)) {
    throw new Error("Paste a public https link to a video file.");
  }
  const res = await fetch(url);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok) throw new Error(`That link answered ${res.status}.`);
  if (!type.startsWith("video/")) {
    throw new Error("That link is a web page, not a video file. Download the video and upload it instead.");
  }
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > MAX_VIDEO) throw new Error("That video is over 150 MB.");
  return { data, ext: type.includes("webm") ? "webm" : type.includes("quicktime") ? "mov" : "mp4" };
}

export const GET = route(async ({ store, owner }) => {
  const projects = await store.list<Project>("projects", { owner }, "created_at", false);
  return Promise.all(
    projects.map(async (p) => {
      const [scenes, jobs] = await Promise.all([
        store.list<Scene>("scenes", { project_id: p.id }, "idx"),
        store.list<Job>("jobs", { project_id: p.id }, "created_at"),
      ]);
      const cover = scenes.find((s) => s.frame_path)?.frame_path ?? scenes.find((s) => s.ref_path)?.ref_path ?? null;
      return {
        id: p.id,
        title: p.title,
        stage: p.stage,
        done: Boolean(p.final_path),
        created_at: p.created_at,
        shots: scenes.length,
        seconds: scenes.reduce((n, s) => n + s.duration, 0),
        spent: jobs.reduce((n, j) => n + j.cost, 0),
        cover: fileUrl(cover),
        video: fileUrl(p.final_path),
      };
    }),
  );
});

export const POST = route(async ({ store, owner, req }) => {
  const form = await req.formData();
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const files = (k: string) => form.getAll(k).filter((f): f is File => f instanceof File && f.size > 0);

  // The browser may have chosen the id already, so it could upload files straight to storage under it.
  const given = text("id");
  const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(given) ? given : crypto.randomUUID();
  const dir = `${owner}/${id}`;
  const mode = text("mode") === "idea" ? "idea" : "copy";

  /** Paths of files the browser already uploaded. Only this video's own folder is accepted. */
  const uploaded = (k: string) =>
    form
      .getAll(k)
      .map(String)
      .filter((p) => p.startsWith(`${dir}/`) && !p.includes(".."));

  let source_path: string | null = mode === "copy" ? (uploaded("source_path")[0] ?? null) : null;
  if (mode === "copy" && !source_path) {
    const upload = files("source")[0];
    const link = text("source_url");
    if (upload) {
      if (upload.size > MAX_VIDEO) throw new Error("That video is over 150 MB.");
      source_path = `${dir}/source.${ext(upload.name, "mp4")}`;
      await store.putFile(source_path, Buffer.from(await upload.arrayBuffer()), upload.type || "video/mp4");
    } else if (link) {
      const got = await download(link);
      source_path = `${dir}/source.${got.ext}`;
      await store.putFile(source_path, got.data, `video/${got.ext}`);
    } else {
      throw new Error("Add the video you want to copy: upload a file or paste a link.");
    }
  } else if (mode === "idea" && !text("idea")) {
    throw new Error("Describe the video you have in mind.");
  }

  const product_paths: string[] = uploaded("product_path").slice(0, 3);
  for (const f of files("products").slice(0, 3)) {
    const path = `${dir}/product-${crypto.randomUUID()}.${ext(f.name, "jpg")}`;
    await store.putFile(path, Buffer.from(await f.arrayBuffer()), f.type || "image/jpeg");
    product_paths.push(path);
  }
  let logo_path: string | null = uploaded("logo_path")[0] ?? null;
  const logo = files("logo")[0];
  if (logo) {
    logo_path = `${dir}/logo.${ext(logo.name, "png")}`;
    await store.putFile(logo_path, Buffer.from(await logo.arrayBuffer()), logo.type || "image/png");
  }

  const models = defaultModels(connections());
  const project = await store.insert<Project>("projects", {
    id,
    owner,
    // Left as the placeholder when blank; the breakdown step then names the video.
    title: text("title") || UNTITLED,
    mode,
    idea: text("idea"),
    source_path,
    product_name: text("product_name"),
    product_notes: text("product_notes"),
    product_paths,
    logo_path,
    changes: text("changes"),
    summary: "",
    summary_is_demo: false,
    stage: "breakdown",
    ...models,
    final_resolution: finalResolution(videoModel(models.final_model)),
    final_path: null,
    error: null,
    created_at: new Date().toISOString(),
  });
  await logActivity(store, owner, "video", mode === "copy" ? "Started a video by copying one" : "Started a video from an idea", { project_id: id });
  return { id: project.id };
});
