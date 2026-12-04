"use client";

import { useState } from "react";

/** True when an image's visible pixels are mostly light, so it needs a dark background to be seen. */
export function isLight(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement("canvas");
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext("2d");
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 48, 48);
    const d = ctx.getImageData(0, 0, 48, 48).data;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 100) continue;
      sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      n++;
    }
    return n > 0 && sum / n > 200;
  } catch {
    return false;
  }
}

/** A brand's logo on a square tile: dark behind a light logo, light behind a dark one, the initial when there is none. */
export default function BrandLogo({ src, name, size = 44 }: { src: string | null; name: string; size?: number }) {
  const [light, setLight] = useState(false);
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-lg ${light ? "bg-ink" : "bg-table"}`}
      style={{ width: size, height: size, borderRadius: Math.max(6, size / 5.5) }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="object-contain" style={{ maxWidth: size * 0.75, maxHeight: size * 0.75 }} onLoad={(e) => setLight(isLight(e.currentTarget))} />
      ) : (
        <span className="font-medium text-graphite" style={{ fontSize: size * 0.4 }}>
          {(name || "?").slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}
