import fs from "node:fs";
import { Readable } from "node:stream";
import { route } from "@/lib/http";
import { localFilePath } from "@/lib/store/local";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

/** Serve a stored file to its owner. Supports byte ranges so videos can be scrubbed. */
export const GET = route<{ path: string[] }>(async ({ store, owner, params, req }) => {
  const path = params.path.join("/");
  if (params.path[0] !== owner) return new Response("Not found", { status: 404 });

  const signed = await store.signedUrl(path);
  if (signed) return Response.redirect(signed, 302);

  const full = localFilePath(path);
  if (!fs.existsSync(full)) return new Response("Not found", { status: 404 });
  const size = fs.statSync(full).size;
  const type = TYPES[path.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    // File names are unique per version, so a stored file never changes.
    "Cache-Control": "private, max-age=31536000, immutable",
  };
  if (new URL(req.url).searchParams.has("download")) {
    headers["Content-Disposition"] = `attachment; filename="${path.split("/").pop()}"`;
  }

  const range = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const body = Readable.toWeb(fs.createReadStream(full, { start, end })) as ReadableStream;
    return new Response(body, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const body = Readable.toWeb(fs.createReadStream(full)) as ReadableStream;
  return new Response(body, { headers: { ...headers, "Content-Length": String(size) } });
});
