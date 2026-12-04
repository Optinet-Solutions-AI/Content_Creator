import "server-only";
import type { Resolution, VideoModel } from "../models";
import { billedSeconds } from "../models";
import { secret, sourceBase, sourceById } from "../account";

// Adapters for the paid video makers. Each turns one approved frame plus a
// motion prompt into a clip. All three are asynchronous: submit, then check.
//
// Written from the makers' official API docs (read 2026-11-30). None of these
// calls has been run against a live account yet.

export interface ClipInput {
  model: VideoModel;
  prompt: string;
  /** JPEG, already 9:16. */
  frame: Buffer;
  resolution: Resolution;
  seconds: number;
}

export interface ClipCheck {
  state: "running" | "succeeded" | "failed";
  /** Download link for the finished clip. Short-lived, so copy it straight away. */
  url?: string;
  error?: string;
}

export interface VideoAdapter {
  submit(input: ClipInput): Promise<string>;
  check(taskId: string): Promise<ClipCheck>;
}

async function call(url: string, key: string, init?: { method?: string; body?: unknown }): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON error page; fall through with the raw text.
  }
  if (!res.ok) {
    const err = (json.error as { message?: string } | undefined)?.message ?? (json.message as string | undefined) ?? text.slice(0, 300);
    throw new Error(`${new URL(url).hostname} said ${res.status}: ${err}`);
  }
  return json;
}

/** Kling's current API: model in the path, static API key. */
function kling(key: string): VideoAdapter {
  const base = sourceBase("kling");
  return {
    async submit({ model, prompt, frame, resolution, seconds }) {
      const json = await call(`${base}/image-to-video/${model.apiModel}`, key, {
        method: "POST",
        body: {
          contents: [
            { type: "prompt", text: prompt },
            // Docs say "URL or Base64"; the older API required base64 without a data: prefix.
            { type: "first_frame", url: frame.toString("base64") },
          ],
          // Kling 4.0 takes only resolution and duration; 3.x also takes the audio and multi-shot switches.
          settings: model.apiModel.startsWith("kling-4")
            ? { resolution, duration: billedSeconds(model, seconds) }
            : { resolution, duration: billedSeconds(model, seconds), audio: "off", multi_shot: false },
        },
      });
      if (json.code !== 0) throw new Error(`Kling refused the clip: ${json.message}`);
      return String((json.data as { id: string }).id);
    },
    async check(taskId) {
      const json = await call(`${base}/tasks?task_ids=${encodeURIComponent(taskId)}`, key);
      const task = (json.data as { status: string; message?: string; outputs?: { type: string; url: string }[] }[])?.[0];
      if (!task) return { state: "failed", error: "Kling no longer knows this task." };
      if (task.status === "succeeded") {
        const url = task.outputs?.find((o) => o.type === "video")?.url ?? task.outputs?.[0]?.url;
        return url ? { state: "succeeded", url } : { state: "failed", error: "Kling finished without a video." };
      }
      if (task.status === "failed") return { state: "failed", error: task.message || "Kling could not make this clip." };
      return { state: "running" };
    },
  };
}

/**
 * The "Ark" task API. BytePlus (Seedance) defines it and Sand AI (Magi 2)
 * offers a compatible copy, so one adapter serves both.
 */
function ark(base: string, key: string, name: string): VideoAdapter {
  return {
    async submit({ model, prompt, frame, resolution, seconds }) {
      const json = await call(`${base}/contents/generations/tasks`, key, {
        method: "POST",
        body: {
          model: model.apiModel,
          content: [
            { type: "text", text: prompt },
            { type: "image_url", role: "first_frame", image_url: { url: `data:image/jpeg;base64,${frame.toString("base64")}` } },
          ],
          resolution,
          ratio: "9:16",
          duration: billedSeconds(model, seconds),
          generate_audio: false,
        },
      });
      if (!json.id) throw new Error(`${name} did not return a task id.`);
      return String(json.id);
    },
    async check(taskId) {
      const json = await call(`${base}/contents/generations/tasks/${encodeURIComponent(taskId)}`, key);
      const status = json.status as string;
      if (status === "succeeded") {
        const url = (json.content as { video_url?: string } | undefined)?.video_url;
        return url ? { state: "succeeded", url } : { state: "failed", error: `${name} finished without a video.` };
      }
      if (status === "failed" || status === "expired" || status === "cancelled") {
        const message = (json.error as { message?: string } | null)?.message;
        return { state: "failed", error: message || `${name} ended the task as ${status}.` };
      }
      return { state: "running" };
    },
  };
}

/**
 * fal.ai's queue: submit, then poll the status link it returns, then read the result.
 * Most image-to-video models there take prompt, image_url and duration; the task id keeps both links.
 */
function fal(key: string): VideoAdapter {
  const headers = { Authorization: `Key ${key}`, "Content-Type": "application/json" };
  const read = async (url: string, init?: RequestInit) => {
    const res = await fetch(url, { ...init, headers });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { res, json };
  };
  return {
    async submit({ model, prompt, frame, seconds }) {
      const { res, json } = await read(`${sourceBase("fal")}/${model.apiModel}`, {
        method: "POST",
        body: JSON.stringify({
          prompt,
          image_url: `data:image/jpeg;base64,${frame.toString("base64")}`,
          duration: String(billedSeconds(model, seconds)),
          aspect_ratio: "9:16",
        }),
      });
      if (!res.ok || !json.status_url || !json.response_url) {
        throw new Error(`fal.ai said ${res.status}: ${JSON.stringify(json.detail ?? json).slice(0, 300)}`);
      }
      return `${json.status_url} ${json.response_url}`;
    },
    async check(taskId) {
      const [statusUrl, responseUrl] = taskId.split(" ");
      const { json } = await read(statusUrl);
      if (json.status !== "COMPLETED") return { state: "running" };
      const out = await read(responseUrl);
      const url = (out.json.video as { url?: string } | undefined)?.url;
      if (url) return { state: "succeeded", url };
      return { state: "failed", error: `fal.ai: ${JSON.stringify(out.json.detail ?? out.json).slice(0, 300)}` };
    },
  };
}

/** The adapter for a model, or null when its key is not set (on the API keys page or the server). */
export function videoAdapter(model: VideoModel): VideoAdapter | null {
  if (model.via === "kling") {
    const key = secret("kling");
    return key ? kling(key) : null;
  }
  if (model.via === "byteplus" || model.via === "sand") {
    const key = secret(model.via);
    return key ? ark(sourceBase(model.via), key, model.via === "sand" ? "Sand AI" : "BytePlus") : null;
  }
  if (model.via === "fal") {
    const key = secret("fal");
    return key ? fal(key) : null;
  }
  if (model.via === "ark" && model.source) {
    const s = sourceById(model.source);
    return s ? ark(s.base.replace(/\/+$/, ""), s.key, s.name) : null;
  }
  return null;
}
