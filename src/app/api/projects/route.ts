import { catalog } from "@/lib/account";
import { connections, defaultModels } from "@/lib/connections";
import { logActivity } from "@/lib/activity";
import { getBrand, studyPage } from "@/lib/providers/brand";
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
      const cover = (p.kind === "image" ? p.final_path : null) ?? scenes.find((s) => s.frame_path)?.frame_path ?? scenes.find((s) => s.ref_path)?.ref_path ?? null;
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
        kind: p.kind ?? "video",
        brand_id: p.brand_id ?? null,
        folder_id: p.folder_id ?? null,
      };
    }),
  );
});

export const POST = route(async ({ store, owner, req, brandId }) => {
  const form = await req.formData();
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const files = (k: string) => form.getAll(k).filter((f): f is File => f instanceof File && f.size > 0);

  // The browser may have chosen the id already, so it could upload files straight to storage under it.
  const given = text("id");
  const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(given) ? given : crypto.randomUUID();
  const dir = `${owner}/${id}`;
  const asked = text("mode");
  // An image post is stored as an "idea" project with kind "image"; its brief is the idea.
  const isImage = asked === "image";
  // "item" is one thing from the brand's catalog: its name, description and photos come with it.
  const brandProfile = brandId === "none" ? null : await getBrand(store, owner, brandId).catch(() => null);
  // Without a brand, a website can still be studied: its text joins the notes the AI plans from.
  const studied = !brandProfile && text("study_url") ? await studyPage(text("study_url")) : null;
  const item = brandProfile?.catalog?.find((c) => c.id === text("item")) ?? null;
  const mode = asked === "idea" || isImage ? "idea" : "copy";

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
  } else if (isImage) {
    if (!item && !text("idea") && !uploaded("reference_path").length && !files("reference").length) {
      throw new Error("Describe the image you want, or add an ad image to copy.");
    }
  } else if (mode === "idea" && !text("idea") && !item && !text("product_name")) {
    throw new Error("Describe the video you have in mind.");
  }

  // The ad image to copy, for an image post.
  let reference_path: string | null = isImage ? (uploaded("reference_path")[0] ?? null) : null;
  const reference = isImage ? files("reference")[0] : undefined;
  if (reference) {
    reference_path = `${dir}/reference.${ext(reference.name, "jpg")}`;
    await store.putFile(reference_path, Buffer.from(await reference.arrayBuffer()), reference.type || "image/jpeg");
  }

  const product_paths: string[] = [...(item?.images ?? []), ...uploaded("product_path")].slice(0, 3);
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
  // No logo given: use the one on the Brand profile.
  if (!logo_path) logo_path = brandProfile?.logo_path ?? null;

  const models = defaultModels(connections());
  const project = await store.insert<Project>("projects", {
    id,
    owner,
    // Left as the placeholder when blank; the breakdown step then names the video.
    title:
      text("title") ||
      (isImage
        ? text("product_name") || item?.name
          ? `${text("product_name") || item?.name} image`
          : text("idea").split(/\s+/).slice(0, 6).join(" ").replace(/[,.;:]$/, "") || "Image post"
        : UNTITLED),
    mode,
    idea: text("idea"),
    source_path,
    product_name: text("product_name") || item?.name || "",
    product_notes: [text("product_notes") || item?.description || "", studied && `From ${studied.host}: ${studied.text}`].filter(Boolean).join("\n\n"),
    product_paths,
    logo_path,
    changes: text("changes"),
    summary: "",
    summary_is_demo: false,
    stage: isImage ? "frames" : "breakdown",
    // Only image posts send these, so creating a video works before the column exists.
    ...(isImage ? { kind: "image" as const, aspect: (["9:16", "4:5", "1:1"].includes(text("aspect")) ? text("aspect") : "4:5") as Project["aspect"] } : {}),
    ...models,
    final_resolution: finalResolution(videoModel(models.final_model, catalog().video)),
    final_path: null,
    error: null,
    created_at: new Date().toISOString(),
    ...(brandProfile ? { brand_id: brandProfile.id } : {}),
    ...(/^[0-9a-f-]{36}$/.test(text("folder_id")) ? { folder_id: text("folder_id") } : {}),
  });
  if (isImage) {
    // One scene per version wanted. The image screen makes them as soon as it opens.
    const versions = Math.min(4, Math.max(1, Number(text("versions")) || 2));
    for (let i = 0; i < versions; i++) {
      await store.insert<Scene>("scenes", {
        id: crypto.randomUUID(),
        owner,
        project_id: id,
        idx: i,
        duration: 0,
        original: "",
        shot:
          text("idea") ||
          (reference_path
            ? "Recreate the attached ad with our product."
            : `A scroll-stopping ad image for ${item?.name || text("product_name") || "our product"}, showing it at its best in a setting that suits it.`),
        motion: "",
        on_screen_text: text("image_text"),
        ref_path: reference_path,
        frame_path: null,
        frame_status: "none",
        draft_path: null,
        draft_status: "none",
        final_path: null,
        final_status: "none",
        error: null,
      });
    }
  }
  await logActivity(
    store,
    owner,
    isImage ? "image" : "video",
    isImage ? "Started an image post" : mode === "copy" ? "Started a video by copying one" : "Started a video from an idea",
    { project_id: id, brand_id: brandProfile?.id },
  );
  return { id: project.id };
});
