import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";

const FPS = 24;

function run(args: string[], allowFailure = false): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg is not installed for this platform."));
    const child = spawn(ffmpegPath, ["-hide_banner", "-y", ...args], { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 || allowFailure) resolve(stderr);
      else reject(new Error(`ffmpeg failed: ${stderr.trim().split("\n").slice(-3).join(" | ")}`));
    });
  });
}

async function inTemp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cc-"));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

/** Fill a WxH frame from any input: scale up to cover, then crop the overflow. */
function fit(width: number, height: number): string {
  return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1`;
}

/** Length of a video in seconds, or 0 when ffmpeg cannot read it. */
export async function videoDuration(video: Buffer): Promise<number> {
  return inTemp(async (dir) => {
    const src = path.join(dir, "in.mp4");
    await fs.writeFile(src, video);
    const out = await run(["-i", src], true);
    const m = out.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
  });
}

/** One JPEG still per timestamp (seconds) from a video. */
export async function stillsAt(video: Buffer, times: number[]): Promise<Buffer[]> {
  return inTemp(async (dir) => {
    const src = path.join(dir, "in.mp4");
    await fs.writeFile(src, video);
    const stills: Buffer[] = [];
    for (const [i, t] of times.entries()) {
      const out = path.join(dir, `s${i}.jpg`);
      await run(["-ss", t.toFixed(2), "-i", src, "-frames:v", "1", "-q:v", "3", out]);
      stills.push(await fs.readFile(out));
    }
    return stills;
  });
}

/**
 * Small stills spread evenly through a video, each with the second it was taken at.
 * Used to show a video to a model that only accepts pictures.
 */
export async function sampleStills(video: Buffer, perSecond: number, max: number): Promise<{ at: number; data: Buffer }[]> {
  const total = await videoDuration(video);
  if (!total) throw new Error("This video could not be read.");
  const rate = Math.min(perSecond, max / total);
  return inTemp(async (dir) => {
    const src = path.join(dir, "in.mp4");
    await fs.writeFile(src, video);
    await run(["-i", src, "-vf", `fps=${rate.toFixed(4)},scale=384:-2`, "-q:v", "5", path.join(dir, "s%04d.jpg")]);
    const names = (await fs.readdir(dir)).filter((n) => n.startsWith("s") && n.endsWith(".jpg")).sort();
    return Promise.all(
      names.slice(0, max).map(async (name, i) => ({ at: Math.round((i / rate) * 10) / 10, data: await fs.readFile(path.join(dir, name)) })),
    );
  });
}

/** A clip made from one still with a slow push-in. No AI involved. */
export async function animatic(frame: Buffer, seconds: number, width: number, height: number): Promise<Buffer> {
  return inTemp(async (dir) => {
    const src = path.join(dir, "in.jpg");
    const out = path.join(dir, "out.mp4");
    await fs.writeFile(src, frame);
    const n = Math.max(1, Math.round(seconds * FPS));
    // Zooming a 2x upscale keeps the push-in smooth instead of stepping pixel by pixel.
    const vf =
      `${fit(width * 2, height * 2)},` +
      `zoompan=z='1+0.08*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${width}x${height}:fps=${FPS}`;
    await run(["-i", src, "-vf", vf, "-frames:v", String(n), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
    return fs.readFile(out);
  });
}

/**
 * Join clips into one silent video, trimming each to its shot length, with an
 * optional logo in the top-right corner. Clips can differ in size; all are fitted to WxH.
 */
export async function joinClips(
  clips: { data: Buffer; seconds: number }[],
  width: number,
  height: number,
  logo?: Buffer | null,
): Promise<Buffer> {
  return inTemp(async (dir) => {
    const args: string[] = [];
    const parts: string[] = [];
    for (const [i, clip] of clips.entries()) {
      const file = path.join(dir, `c${i}.mp4`);
      await fs.writeFile(file, clip.data);
      args.push("-i", file);
      parts.push(`[${i}:v]trim=0:${clip.seconds},setpts=PTS-STARTPTS,${fit(width, height)},fps=${FPS}[v${i}]`);
    }
    let filter = `${parts.join(";")};${clips.map((_, i) => `[v${i}]`).join("")}concat=n=${clips.length}:v=1:a=0[joined]`;
    let last = "[joined]";
    if (logo) {
      const file = path.join(dir, "logo.png");
      await fs.writeFile(file, logo);
      args.push("-i", file);
      const margin = Math.round(width * 0.045);
      filter += `;[${clips.length}:v]scale=${Math.round(width * 0.2)}:-1[logo];[joined][logo]overlay=W-w-${margin}:${margin}[branded]`;
      last = "[branded]";
    }
    const out = path.join(dir, "out.mp4");
    await run([...args, "-filter_complex", filter, "-map", last, "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
    return fs.readFile(out);
  });
}
