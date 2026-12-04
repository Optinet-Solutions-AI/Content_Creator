import "server-only";
import sharp from "sharp";
import { brandBrief, getBrand } from "./providers/brand";
import type { Brand, Job, JobKind, Project, ProjectState, Scene } from "./types";
import type { Store } from "./store";
import { catalog } from "./account";
import { clipCost, draftResolution, finalResolution, imageModel, pixelSize, videoModel } from "./models";
import { animatic, joinClips, stillsAt } from "./ffmpeg";
import { imageReady, renderFrame, type Ref } from "./providers/image";
import { videoAdapter } from "./providers/video";
import { ANALYSIS_COST, analysisVia, breakdownIdea, breakdownVideo } from "./providers/analyze";

// The four steps: breakdown, frames, draft clips, final clips.
// Nothing here spends money without being called from a button the user pressed.

/** The title a video has until the user or the breakdown gives it a real one. */
export const UNTITLED = "Untitled video";

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();

function videoMimeOf(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase();
  return ext === "webm" ? "video/webm" : ext === "mov" ? "video/mov" : "video/mp4";
}

function mimeOf(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase();
  return ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}

async function newJob(store: Store, p: Project, kind: JobKind, model: string, extra: Partial<Job> = {}): Promise<Job> {
  return store.insert<Job>("jobs", {
    id: uid(),
    owner: p.owner,
    project_id: p.id,
    scene_id: null,
    kind,
    model,
    resolution: null,
    status: "running",
    task_id: null,
    cost: 0,
    error: null,
    created_at: now(),
    updated_at: now(),
    ...extra,
  });
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function loadState(store: Store, id: string): Promise<ProjectState | null> {
  const project = await store.get<Project>("projects", id);
  if (!project) return null;
  const [scenes, jobs] = await Promise.all([
    store.list<Scene>("scenes", { project_id: id }, "idx"),
    store.list<Job>("jobs", { project_id: id }, "created_at"),
  ]);
  return { project, scenes, jobs };
}

/** Step 1. Read the reference video (or the idea) and write the shot list. Replaces any existing shots. */
export async function runBreakdown(store: Store, p: Project): Promise<void> {
  const job = await newJob(store, p, "analysis", analysisVia() ?? "built-in");
  try {
    // Product photos go along too, shrunk, so the model can name and describe the product itself.
    const photos = await Promise.all(
      p.product_paths.slice(0, 3).map(async (path) => ({
        data: await sharp(await store.readFile(path)).rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer(),
        mime: "image/jpeg",
      })),
    );
    const brand = p.brand_id ? await getBrand(store, p.owner, p.brand_id).catch(() => null) : null;
    const brief = { product_name: p.product_name, product_notes: p.product_notes, changes: p.changes, idea: p.idea, photos, brand: brandBrief(brand) };
    const source = p.source_path ? await store.readFile(p.source_path) : null;
    const result = source ? await breakdownVideo(source, videoMimeOf(p.source_path!), brief) : await breakdownIdea(brief);

    // One still per shot from the reference, taken a third of the way in, to copy the framing from.
    let stills: Buffer[] = [];
    if (source) {
      stills = await stillsAt(source, result.shots.map((s) => s.start + s.duration / 3)).catch(() => []);
    }

    for (const old of await store.list<Scene>("scenes", { project_id: p.id }, "idx")) await store.remove("scenes", old.id);
    for (const [i, s] of result.shots.entries()) {
      let ref_path: string | null = null;
      if (stills[i]) {
        ref_path = `${p.owner}/${p.id}/ref-${uid()}.jpg`;
        await store.putFile(ref_path, stills[i], "image/jpeg");
      }
      await store.insert<Scene>("scenes", {
        id: uid(),
        owner: p.owner,
        project_id: p.id,
        idx: i,
        duration: s.duration,
        original: s.original,
        shot: s.shot,
        motion: s.motion,
        on_screen_text: s.on_screen_text,
        ref_path,
        frame_path: null,
        frame_status: "none",
        draft_path: null,
        draft_status: "none",
        final_path: null,
        final_status: "none",
        error: null,
      });
    }
    // Fill only what the user left blank; never overwrite their own words.
    await store.update<Project>("projects", p.id, {
      summary: result.summary,
      summary_is_demo: result.demo,
      stage: "breakdown",
      error: null,
      product_name: p.product_name || result.product_name,
      product_notes: p.product_notes || result.product_notes,
      title: p.title && p.title !== UNTITLED ? p.title : result.title || p.product_name || result.product_name || UNTITLED,
    });
    await store.update<Job>("jobs", job.id, { status: "succeeded", cost: result.demo ? 0 : ANALYSIS_COST, updated_at: now() });
  } catch (e) {
    await store.update<Project>("projects", p.id, { error: message(e) });
    await store.update<Job>("jobs", job.id, { status: "failed", error: message(e), updated_at: now() });
    throw e;
  }
}

/** The prompt for one version of an image post: a finished ad image, not a frame of a moving shot. */
function imagePrompt(p: Project, s: Scene, hasRef: boolean, productCount: number, hasLogo: boolean): string {
  const lines = [
    `Create one finished, scroll-stopping social media ad image, shaped ${p.aspect ?? "4:5"}. Photorealistic unless the brief says otherwise. No watermark, no borders.`,
    `The brief: ${s.shot || p.idea}`,
    s.on_screen_text
      ? `Show this text on the image, spelled exactly, large and easy to read, placed where it does not cover the product: "${s.on_screen_text}"`
      : "No text on the image.",
    p.changes && `Direction from the business owner: ${p.changes}`,
  ];
  let n = 1;
  if (hasRef) {
    lines.push(
      `Attached image ${n++} is an ad from another brand to use as the model. Copy its layout, composition, lighting and style. ` +
        "Do not copy its product, brand name, logo, text or the identity of any person in it.",
    );
  }
  if (productCount) {
    lines.push(
      `Attached image${productCount > 1 ? `s ${n} to ${n + productCount - 1} show` : ` ${n} shows`} the real product, ${p.product_name || "the product"}` +
        `${p.product_notes ? ` (${p.product_notes})` : ""}. Reproduce it exactly: same shape, proportions, colour, pattern and material.`,
    );
    n += productCount;
  } else if (p.product_name) {
    lines.push(`The product is ${p.product_name}${p.product_notes ? `: ${p.product_notes}` : ""}.`);
  }
  if (hasLogo) lines.push(`Attached image ${n} is the brand logo. Place it small and clean in a corner, reproduced exactly.`);
  return lines.filter(Boolean).join("\n");
}

/** The brand's look, added to every picture prompt so videos and images match the business. */
function brandLook(brand: Brand | null, isImage: boolean): string {
  if (!brand) return "";
  const lines = [
    brand.name && `The business is ${brand.name}${brand.tone ? `, whose look is ${brand.tone.toLowerCase()}` : ""}.`,
    brand.colors.length &&
      (isImage
        ? `Brand colours: ${brand.colors.join(", ")}. Use them for any text, shapes or background accents.`
        : `Brand colours: ${brand.colors.join(", ")}. Let them show naturally in the setting, props or styling; do not paint the scene in them.`),
  ].filter(Boolean);
  return lines.length ? `\n${lines.join("\n")}` : "";
}

function framePrompt(p: Project, s: Scene, hasRef: boolean, productCount: number, hasLogo: boolean, redoNote?: string): string {
  if (p.kind === "image" && !redoNote) return imagePrompt(p, s, hasRef, productCount, hasLogo);
  if (redoNote) {
    return (
      (p.kind === "image"
        ? `The first attached image is a ${p.aspect ?? "4:5"} social media ad image. Make this one change and keep everything else exactly as it is `
        : "The first attached image is the current frame of a vertical 9:16 video ad. Make this one change and keep everything else exactly as it is ") +
      `(same person, setting, framing and lighting): ${redoNote}\n` +
      (productCount ? `The other attached image${productCount > 1 ? "s show" : " shows"} the real product (${p.product_name}). It must stay true to those photos.` : "")
    );
  }
  const lines = [
    "Create one photorealistic still frame for a vertical 9:16 short video ad. No captions, no text, no watermark, no borders.",
    `The shot: ${s.shot}`,
    s.motion && `It is the first frame of a moving shot (${s.motion}), so compose it with room for that movement.`,
    p.changes && `Overall direction from the business owner: ${p.changes}`,
  ];
  let n = 1;
  if (hasRef) {
    lines.push(
      `Attached image ${n++} is a composition reference from another ad. Copy only its framing, pose, setting type and lighting. ` +
        "Do not copy its product, its brand, any text in it, or the identity of any person in it; use a different person.",
    );
  }
  if (productCount) {
    lines.push(
      `Attached image${productCount > 1 ? `s ${n} to ${n + productCount - 1} show` : ` ${n} shows`} the real product, ${p.product_name}` +
        `${p.product_notes ? ` (${p.product_notes})` : ""}. Reproduce it exactly: same shape, length, proportions, colour, pattern and material. Do not redesign it.`,
    );
    n += productCount;
  } else if (p.product_name) {
    lines.push(`The product is ${p.product_name}${p.product_notes ? `: ${p.product_notes}` : ""}.`);
  }
  if (hasLogo) lines.push(`Attached image ${n} is the brand logo. Only show it if the shot calls for a logo, and then reproduce it exactly.`);
  return lines.filter(Boolean).join("\n");
}

/** Step 2. Make (or redo) the still for one shot. A redo note edits the current frame instead of starting over. */
export async function makeFrame(store: Store, p: Project, s: Scene, redoNote?: string): Promise<Scene> {
  const model = imageModel(p.frame_model, catalog().image);
  if (!imageReady(model)) throw new Error(`${model.name} is not connected. Add its key on the Models page, or pick another frame model.`);
  const job = await newJob(store, p, "frame", model.id, { scene_id: s.id });
  await store.update<Scene>("scenes", s.id, { frame_status: "working", error: null });
  try {
    const refs: Ref[] = [];
    const editing = Boolean(redoNote && s.frame_path);
    if (editing) refs.push({ data: await store.readFile(s.frame_path!), mime: "image/jpeg" });
    else if (s.ref_path) refs.push({ data: await store.readFile(s.ref_path), mime: "image/jpeg" });
    const products = p.product_paths.slice(0, 3);
    for (const path of products) refs.push({ data: await store.readFile(path), mime: mimeOf(path) });
    const useLogo = !editing && Boolean(p.logo_path);
    const aspect = p.kind === "image" ? (p.aspect ?? "4:5") : "9:16";
    if (useLogo) refs.push({ data: await store.readFile(p.logo_path!), mime: mimeOf(p.logo_path!) });

    const frame = await renderFrame({
      model,
      prompt:
        framePrompt(p, s, !editing && Boolean(s.ref_path), products.length, useLogo, editing ? redoNote : undefined) +
        brandLook(p.brand_id ? await getBrand(store, p.owner, p.brand_id).catch(() => null) : null, p.kind === "image"),
      refs,
      label: p.kind === "image" ? `Version ${s.idx + 1}` : `Shot ${s.idx + 1}`,
      cardText: redoNote ? `${s.shot} (${redoNote})` : s.shot,
      aspect,
    });
    const frame_path = `${p.owner}/${p.id}/frame-${uid()}.jpg`;
    await store.putFile(frame_path, frame, "image/jpeg");
    await store.update<Job>("jobs", job.id, { status: "succeeded", cost: model.rate, updated_at: now() });
    // A new frame makes any clip built on the old one out of date.
    return store.update<Scene>("scenes", s.id, {
      frame_path,
      frame_status: "ready",
      draft_path: null,
      draft_status: "none",
      final_path: null,
      final_status: "none",
    });
  } catch (e) {
    await store.update<Job>("jobs", job.id, { status: "failed", error: message(e), updated_at: now() });
    return store.update<Scene>("scenes", s.id, { frame_status: s.frame_path ? "ready" : "failed", error: message(e) });
  }
}

function clipPrompt(p: Project, s: Scene): string {
  return [
    s.motion || "Subtle natural movement.",
    `The scene: ${s.shot}`,
    p.product_name && `Keep ${p.product_name} exactly as it appears in the first frame: same shape, length, colour and pattern throughout.`,
    "Realistic motion, steady exposure, no text or captions, no cuts.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Steps 3 and 4. Start the clip for one shot at draft or final quality. */
export async function startClip(store: Store, p: Project, s: Scene, stage: "draft" | "final"): Promise<void> {
  if (!s.frame_path) throw new Error("This shot has no frame yet.");
  const model = videoModel(stage === "draft" ? p.draft_model : p.final_model, catalog().video);
  const resolution = stage === "draft" ? draftResolution(model) : finalResolution(model, p.final_resolution);
  const statusKey = `${stage}_status` as const;
  const pathKey = `${stage}_path` as const;
  const frame = await store.readFile(s.frame_path);

  if (model.via === "animatic") {
    const job = await newJob(store, p, stage, model.id, { scene_id: s.id, resolution });
    await store.update<Scene>("scenes", s.id, { [statusKey]: "working", error: null });
    try {
      const { width, height } = pixelSize(resolution);
      const clip = await animatic(frame, s.duration, width, height);
      const path = `${p.owner}/${p.id}/${stage}-${uid()}.mp4`;
      await store.putFile(path, clip, "video/mp4");
      await store.update<Scene>("scenes", s.id, { [pathKey]: path, [statusKey]: "ready" });
      await store.update<Job>("jobs", job.id, { status: "succeeded", updated_at: now() });
    } catch (e) {
      await store.update<Scene>("scenes", s.id, { [statusKey]: "failed", error: message(e) });
      await store.update<Job>("jobs", job.id, { status: "failed", error: message(e), updated_at: now() });
    }
    return;
  }

  if (model.via === "mac-mini") {
    throw new Error("The Mac mini is not connected yet. Pick another model for now.");
  }

  const adapter = videoAdapter(model);
  if (!adapter) throw new Error(`${model.name} is not connected. Add its key on the Models page, or pick another model.`);
  const job = await newJob(store, p, stage, model.id, { scene_id: s.id, resolution });
  try {
    const task_id = await adapter.submit({ model, prompt: clipPrompt(p, s), frame, resolution, seconds: s.duration });
    await store.update<Job>("jobs", job.id, { task_id, updated_at: now() });
    await store.update<Scene>("scenes", s.id, { [statusKey]: "working", error: null });
  } catch (e) {
    await store.update<Job>("jobs", job.id, { status: "failed", error: message(e), updated_at: now() });
    await store.update<Scene>("scenes", s.id, { [statusKey]: "failed", error: message(e) });
  }
}

const finishing = new Set<string>();

/** Check every clip still being made for this project and collect the ones that are done. */
export async function advance(store: Store, state: ProjectState): Promise<boolean> {
  let changed = false;
  for (const job of state.jobs) {
    if (job.status !== "running" || !job.task_id || !job.scene_id || finishing.has(job.id)) continue;
    if (job.kind !== "draft" && job.kind !== "final") continue;
    const model = videoModel(job.model, catalog().video);
    const adapter = videoAdapter(model);
    const scene = state.scenes.find((s) => s.id === job.scene_id);
    if (!adapter || !scene) continue;
    finishing.add(job.id);
    try {
      const result = await adapter.check(job.task_id);
      if (result.state === "running") continue;
      changed = true;
      const statusKey = `${job.kind}_status` as const;
      if (result.state === "failed") {
        await store.update<Scene>("scenes", scene.id, { [statusKey]: "failed", error: result.error ?? "The clip failed." });
        await store.update<Job>("jobs", job.id, { status: "failed", error: result.error ?? null, updated_at: now() });
        continue;
      }
      const res = await fetch(result.url!);
      if (!res.ok) throw new Error(`Could not download the finished clip (${res.status}).`);
      const path = `${job.owner}/${job.project_id}/${job.kind}-${uid()}.mp4`;
      await store.putFile(path, Buffer.from(await res.arrayBuffer()), "video/mp4");
      await store.update<Scene>("scenes", scene.id, { [`${job.kind}_path`]: path, [statusKey]: "ready" });
      const resolution = job.resolution as Parameters<typeof clipCost>[1];
      await store.update<Job>("jobs", job.id, { status: "succeeded", cost: clipCost(model, resolution, scene.duration), updated_at: now() });
    } catch (e) {
      // Leave the job running so the next check tries again; a network blip should not lose a paid clip.
      console.error("advance", job.id, message(e));
    } finally {
      finishing.delete(job.id);
    }
  }
  return changed;
}

/** Join the clips of one stage into a single silent video, trimmed to each shot's length, logo on top. */
export async function joinStage(store: Store, state: ProjectState, stage: "draft" | "final"): Promise<string> {
  const { project: p, scenes } = state;
  const missing = scenes.filter((s) => !s[`${stage}_path`]);
  if (missing.length) throw new Error(`Shot ${missing[0].idx + 1} has no ${stage} clip yet.`);
  const model = videoModel(stage === "draft" ? p.draft_model : p.final_model, catalog().video);
  const resolution = stage === "draft" ? draftResolution(model) : finalResolution(model, p.final_resolution);
  const { width, height } = pixelSize(resolution);
  const clips = await Promise.all(scenes.map(async (s) => ({ data: await store.readFile(s[`${stage}_path`]!), seconds: s.duration })));
  const logo = p.logo_path ? await store.readFile(p.logo_path) : null;
  const job = await newJob(store, p, "join", "built-in");
  try {
    const video = await joinClips(clips, width, height, logo);
    const path = `${p.owner}/${p.id}/${stage}-joined-${uid()}.mp4`;
    await store.putFile(path, video, "video/mp4");
    await store.update<Job>("jobs", job.id, { status: "succeeded", updated_at: now() });
    return path;
  } catch (e) {
    await store.update<Job>("jobs", job.id, { status: "failed", error: message(e), updated_at: now() });
    throw e;
  }
}
