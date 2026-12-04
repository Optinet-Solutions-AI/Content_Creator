import sharp from "sharp";
import { logActivity } from "@/lib/activity";
import { NotFound, route } from "@/lib/http";
import { loadState } from "@/lib/pipeline";
import { getBrand } from "@/lib/providers/brand";
import { textPath, textWidth } from "@/lib/text-shapes";
import type { Project, Scene } from "@/lib/types";

type Position = "top" | "center" | "bottom";
type Style = "light" | "dark" | "brand";

/** Break text into lines no wider than max at this size. */
function wrap(text: string, size: number, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size) > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const esc = (s: string) => s.replace(/[<>&"]/g, "");

/**
 * Put text on an image version, drawn letter by letter from a bundled font, so it is always spelled exactly
 * as typed (image models often misspell). The result is a new version, picked as the image; the original stays.
 */
export const POST = route<{ id: string }>(async ({ store, params, req, owner }) => {
  const body = (await req.json()) as { scene_id?: string; headline?: string; sub?: string; position?: Position; style?: Style };
  const headline = (body.headline ?? "").trim().slice(0, 120);
  const sub = (body.sub ?? "").trim().slice(0, 160);
  if (!headline && !sub) throw new Error("Type the text to put on the image.");
  const position: Position = ["top", "center", "bottom"].includes(body.position ?? "") ? body.position! : "bottom";
  const style: Style = ["light", "dark", "brand"].includes(body.style ?? "") ? body.style! : "light";

  const project = await store.get<Project>("projects", params.id);
  if (!project) throw new NotFound("That image post");
  if (project.kind !== "image") throw new Error("Text can be added to image posts only.");
  const source = body.scene_id ? await store.get<Scene>("scenes", body.scene_id) : null;
  if (!source || source.project_id !== project.id || !source.frame_path) throw new Error("Pick a finished version to add text to.");

  const input = await store.readFile(source.frame_path);
  const img = sharp(input).rotate();
  const { width: W = 1024, height: H = 1280 } = await img.metadata();

  // Size the headline so it fits in at most three lines.
  const max = W * 0.84;
  let size = W * 0.085;
  let lines = headline ? wrap(headline, size, max) : [];
  while (lines.length > 3 && size > W * 0.04) {
    size *= 0.9;
    lines = wrap(headline, size, max);
  }
  const subSize = Math.max(W * 0.032, size * 0.42);
  const subLines = sub ? wrap(sub, subSize, max) : [];
  const lead = size * 1.15;
  const subLead = subSize * 1.35;
  const blockH = lines.length * lead + (subLines.length ? subSize * 0.6 + subLines.length * subLead : 0);
  const pad = H * 0.07;
  const top = position === "top" ? pad : position === "bottom" ? H - pad - blockH : (H - blockH) / 2;

  const brandColor = (await getBrand(store, owner, project.brand_id).catch(() => null))?.colors?.[0] ?? "#1c1c1c";
  const ink = style === "dark" ? "#111111" : "#ffffff";
  const shade = style === "dark" ? "255,255,255" : "0,0,0";

  // A soft band behind the text keeps it readable on any picture.
  let backdrop = "";
  if (style === "brand") {
    backdrop = `<rect x="0" y="${top - pad * 0.6}" width="${W}" height="${blockH + pad * 1.2}" fill="${esc(brandColor)}" fill-opacity="0.88"/>`;
  } else {
    const bandTop = position === "top" ? 0 : position === "bottom" ? Math.max(0, top - pad * 2.5) : top - pad;
    const bandH = position === "center" ? blockH + pad * 2 : position === "top" ? top + blockH + pad * 2.5 : H - bandTop;
    const [a, b] = position === "top" ? ["0.72", "0"] : position === "bottom" ? ["0", "0.75"] : ["0.5", "0.5"];
    backdrop =
      `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${shade})" stop-opacity="${a}"/>` +
      `<stop offset="1" stop-color="rgb(${shade})" stop-opacity="${b}"/></linearGradient></defs>` +
      `<rect x="0" y="${bandTop}" width="${W}" height="${bandH}" fill="url(#g)"/>`;
  }

  const shapes: string[] = [];
  let y = top;
  for (const l of lines) {
    y += lead;
    shapes.push(textPath(l, W / 2, y - lead * 0.22, size, { fill: ink, anchor: "middle" }));
  }
  if (subLines.length) y += subSize * 0.6;
  for (const l of subLines) {
    y += subLead;
    shapes.push(textPath(l, W / 2, y - subLead * 0.25, subSize, { fill: ink, anchor: "middle" }));
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${backdrop}${shapes.join("")}</svg>`;
  const out = await img.composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).jpeg({ quality: 92 }).toBuffer();

  const path = `${project.owner}/${project.id}/text-${crypto.randomUUID()}.jpg`;
  await store.putFile(path, out, "image/jpeg");
  const scenes = await store.list<Scene>("scenes", { project_id: project.id }, "idx");
  const added = await store.insert<Scene>("scenes", {
    ...source,
    id: crypto.randomUUID(),
    idx: scenes[scenes.length - 1].idx + 1,
    on_screen_text: [headline, sub].filter(Boolean).join(" / "),
    frame_path: path,
    frame_status: "approved",
    error: null,
  });
  await store.update<Project>("projects", project.id, { final_path: path, stage: "final" });
  for (const s of scenes) if (s.frame_path && s.frame_status === "approved") await store.update<Scene>("scenes", s.id, { frame_status: "ready" });
  await logActivity(store, project.owner, "image", `Added text to "${project.title}" as version ${added.idx + 1}`, { project_id: project.id });
  return (await loadState(store, project.id))!;
});
