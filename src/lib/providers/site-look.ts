import "server-only";
import sharp from "sharp";

// Finding a website's brand colours and logo without a browser: its stylesheets' colour
// variables, the colours it uses most, and the best logo image it offers.

type RGB = [number, number, number];

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const hex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, "0")).join("")}`;

function hslToRgb(h: number, s: number, l: number): RGB {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function oklchToRgb(L: number, C: number, h: number): RGB {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(0, x) ** (1 / 2.4) - 0.055)) as RGB;
}

const num = (s: string) => parseFloat(s);

/** One CSS colour value as #rrggbb, or null when it is not a plain colour. */
export function toHex(value: string): string | null {
  const v = value.trim().toLowerCase();
  let m = v.match(/^#([0-9a-f]{6}|[0-9a-f]{3})\b/);
  if (m) return m[1].length === 3 ? `#${m[1].split("").map((c) => c + c).join("")}` : `#${m[1]}`;
  m = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  if (m) return hex([num(m[1]), num(m[2]), num(m[3])]);
  m = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/);
  if (m) return hex(hslToRgb(num(m[1]), num(m[2]), num(m[3])));
  // Bare "H S% L%", as shadcn/ui themes store them.
  m = v.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  if (m) return hex(hslToRgb(num(m[1]), num(m[2]), num(m[3])));
  m = v.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/);
  if (m) return hex(oklchToRgb(m[2] ? num(m[1]) / 100 : num(m[1]), num(m[3]), num(m[4])));
  return null;
}

const NAMED = /^--(?:color-)?(primary|secondary|accent|brand|brand-[a-z0-9-]+|background|foreground|main|highlight|theme)$/;

/** Colour variables a theme names on purpose (--primary, --accent, --brand...), first value of each. */
export function namedColors(css: string): { name: string; hex: string }[] {
  const out = new Map<string, string>();
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;}]+)/gi)) {
    const name = m[1].toLowerCase();
    const short = name.match(NAMED)?.[1];
    if (!short || out.has(short)) continue;
    const h = toHex(m[2]);
    if (h) out.set(short, h);
  }
  return [...out.entries()].map(([name, h]) => ({ name, hex: h }));
}

function colourful(h: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b) >= 24;
}

/** The colours used most in some CSS or HTML, greys left out. */
export function frequentColors(text: string): string[] {
  const counts = new Map<string, number>();
  for (const m of text.matchAll(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)/gi)) {
    const h = toHex(m[0]);
    if (h && colourful(h)) counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 8);
}

async function fetchLimited(url: URL, max: number): Promise<{ data: Buffer; type: string } | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ContentCreatorBot/1.0)" }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > max) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return data.length > max ? null : { data, type: res.headers.get("content-type") ?? "" };
  } catch {
    return null;
  }
}

/** The page's own stylesheets (up to four, same site), joined with its inline styles. */
export async function siteCss(html: string, base: URL): Promise<string> {
  const inline = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const links = [...html.matchAll(/<link[^>]+rel=["'][^"']*stylesheet[^"']*["'][^>]*>/gi)]
    .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1])
    .filter((h): h is string => Boolean(h))
    .map((h) => new URL(h, base))
    .filter((u) => u.hostname === base.hostname)
    .slice(0, 4);
  const sheets = await Promise.all(links.map(async (u) => (await fetchLimited(u, 1_500_000))?.data.toString("utf8") ?? ""));
  return [inline, ...sheets].join("\n");
}

/** Largest PNG inside a .ico file, or null (icons stored as bitmaps are skipped). */
function pngFromIco(ico: Buffer): Buffer | null {
  if (ico.length < 6 || ico.readUInt16LE(2) !== 1) return null;
  let best: Buffer | null = null;
  let bestSize = 0;
  for (let i = 0; i < ico.readUInt16LE(4); i++) {
    const o = 6 + i * 16;
    if (o + 16 > ico.length) break;
    const w = ico[o] || 256;
    const size = ico.readUInt32LE(o + 8);
    const off = ico.readUInt32LE(o + 12);
    const data = ico.subarray(off, off + size);
    if (data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" && w > bestSize) {
      best = Buffer.from(data);
      bestSize = w;
    }
  }
  return best;
}

export interface FoundLogo {
  png: Buffer;
  /** Where it came from: a logo image on the page, the site's icon, or a text logo made from its name. */
  source: "image" | "icon" | "wordmark";
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}=["']([^"']+)["']`, "i"))?.[1];

/** Turn any image into a PNG no wider than 1024 px. Returns null for anything unreadable or too small to use. */
async function asPng(data: Buffer, type: string, minSide: number): Promise<Buffer | null> {
  try {
    const input = type.includes("icon") || type.includes("ico") ? pngFromIco(data) : data;
    if (!input) return null;
    const img = sharp(input, { density: 300 });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || Math.max(meta.width, meta.height) < minSide) return null;
    return await img.resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  } catch {
    return null;
  }
}

/** A plain text logo, the site's name spaced out in its main colour, for sites whose logo is just styled text. */
export async function wordmark(name: string, color: string): Promise<Buffer> {
  const text = name.trim().slice(0, 24) || "Brand";
  const size = 120;
  const width = Math.round(text.length * size * 0.82 + 80);
  const safe = text.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="200">
    <text x="50%" y="140" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" letter-spacing="18" fill="${color}">${safe}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).trim().png().toBuffer();
}

/** The best logo the site offers: an image marked as its logo, then an icon its page declares. */
export async function findLogo(html: string, base: URL): Promise<FoundLogo | null> {
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const logoImg = imgs.find((t) => /logo/i.test(`${attr(t, "src")} ${attr(t, "alt")} ${attr(t, "class")} ${attr(t, "id")}`));
  const icons = [...html.matchAll(/<link\b[^>]*rel=["'][^"']*icon[^"']*["'][^>]*>/gi)].map((m) => m[0]);
  const bySize = (t: string) => (/\.svg(\?|$)/i.test(attr(t, "href") ?? "") ? 10000 : Number(attr(t, "sizes")?.split("x")[0] ?? 0) || (/apple/i.test(t) ? 180 : 32));
  icons.sort((a, b) => bySize(b) - bySize(a));

  const tries: [string | undefined, FoundLogo["source"], number][] = [
    [logoImg ? (attr(logoImg, "src") ?? undefined) : undefined, "image", 32],
    // Only icons the page declares. A bare /favicon.ico is often the website builder's own default
    // (Lovable, Next.js, Vercel...), not the business's logo.
    ...icons.map((t) => [attr(t, "href"), "icon", 96] as [string | undefined, FoundLogo["source"], number]),
  ];
  for (const [href, source, minSide] of tries) {
    if (!href || href.startsWith("data:")) continue;
    let url: URL;
    try {
      url = new URL(href.replace(/&amp;/g, "&"), base);
    } catch {
      continue;
    }
    // Next.js image URLs wrap the real file; ask for it directly.
    if (url.pathname === "/_next/image" && url.searchParams.get("url")) url = new URL(url.searchParams.get("url")!, base);
    const got = await fetchLimited(url, 5_000_000);
    if (!got) continue;
    const png = await asPng(got.data, got.type || url.pathname, minSide);
    if (png) return { png, source };
  }
  return null;
}

/** The main colours in a logo, most used first, ignoring transparent, white and black. */
export async function logoColors(png: Buffer): Promise<string[]> {
  const { data, info } = await sharp(png).resize(64, 64, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const counts = new Map<string, number>();
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] < 128) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (Math.max(r, g, b) > 240 && Math.min(r, g, b) > 225) continue;
    if (Math.max(r, g, b) < 20) continue;
    const key = hex([Math.round(r / 24) * 24, Math.round(g / 24) * 24, Math.round(b / 24) * 24]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 4);
}
