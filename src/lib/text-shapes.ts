import "server-only";
import path from "node:path";
import opentype from "opentype.js";

// Text drawn as shapes. Servers like Vercel's have no fonts installed, so SVG <text> turned into
// images there comes out blank. Drawing each letter as a path from a bundled font avoids that.
// Font: Libre Baskerville, SIL Open Font License (src/assets/fonts/OFL.txt).

let font: opentype.Font | null = null;

function load(): opentype.Font {
  font ??= opentype.loadSync(path.join(process.cwd(), "src/assets/fonts/LibreBaskerville.ttf"));
  return font;
}

/** Width of a line of text at a size, in pixels, including extra space between letters. */
export function textWidth(text: string, size: number, letterSpacing = 0): number {
  const f = load();
  return f.getAdvanceWidth(text, size) + Math.max(0, text.length - 1) * letterSpacing;
}

/**
 * One line of text as an SVG <path>. x is the left edge, or the centre with anchor "middle";
 * y is the baseline.
 */
export function textPath(
  text: string,
  x: number,
  y: number,
  size: number,
  opts: { fill: string; letterSpacing?: number; anchor?: "start" | "middle" } = { fill: "#000" },
): string {
  const f = load();
  const spacing = opts.letterSpacing ?? 0;
  let cursor = opts.anchor === "middle" ? x - textWidth(text, size, spacing) / 2 : x;
  const parts: string[] = [];
  for (const ch of text) {
    parts.push(f.getPath(ch, cursor, y, size).toPathData(2));
    cursor += f.getAdvanceWidth(ch, size) + spacing;
  }
  return `<path fill="${opts.fill}" d="${parts.join(" ")}"/>`;
}
