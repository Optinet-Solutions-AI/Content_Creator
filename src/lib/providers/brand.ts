import "server-only";
import { secret } from "../account";
import type { Store } from "../store";
import { shootSite } from "./site-shot";
import { findLogo, frequentColors, logoColors, namedColors, siteCss, wordmark, type FoundLogo } from "./site-look";
import type { Brand } from "../types";

/**
 * One of the user's brands: the one asked for when it exists, else the most recently edited.
 * Null before any brand is saved.
 */
export async function getBrand(store: Store, owner: string, id?: string | null): Promise<Brand | null> {
  const all = await store.list<Brand>("brands", { owner }, "updated_at", false);
  return all.find((b) => b.id === id) ?? all[0] ?? null;
}

// Reading a business from its website: the page's own text and links, then OpenAI to sum it up.

export const READ_COST = 0.01;

export type BrandFacts = Pick<
  Brand,
  "name" | "what_they_sell" | "products" | "audience" | "tone" | "market" | "industry" | "differentiator" | "words_use" | "colors" | "instagram" | "facebook" | "tiktok" | "linkedin"
>;

/** Refuse addresses on this machine or a private network. */
export function publicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    throw new Error("That is not a web address.");
  }
  if (!/^https?:$/.test(url.protocol) || /^(localhost|127\.|10\.|0\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(url.hostname) || !url.hostname.includes(".")) {
    throw new Error("Use the public address of the website, like example.com.");
  }
  return url;
}

const SOCIAL: [keyof BrandFacts, RegExp][] = [
  ["instagram", /https?:\/\/(?:www\.)?instagram\.com\/(?!p\/|reel\/|explore\/|accounts\/)[A-Za-z0-9_.]+\/?/i],
  ["facebook", /https?:\/\/(?:www\.|m\.)?facebook\.com\/(?!sharer|share|dialog|plugins|tr\b)[A-Za-z0-9_.\-/]+/i],
  ["tiktok", /https?:\/\/(?:www\.)?tiktok\.com\/@[A-Za-z0-9_.]+/i],
  ["linkedin", /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|in)\/[A-Za-z0-9_\-%]+\/?/i],
];

function textOf(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Read a web page as plain text, to study a site without saving it as a brand: a competitor,
 * a supplier, a venue. No AI call; the text goes into the brief as it is.
 */
export async function studyPage(raw: string): Promise<{ host: string; text: string }> {
  const url = publicUrl(raw);
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ContentCreatorBot/1.0)", Accept: "text/html" },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new Error("The website to study did not answer. Check the address.");
  });
  if (!res.ok) throw new Error(`The website to study answered ${res.status}.`);
  const html = (await res.text()).slice(0, 1_000_000);
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? "";
  const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? "";
  return { host: url.hostname.replace(/^www\./, ""), text: [title, description, textOf(html)].filter(Boolean).join(" ").slice(0, 2000) };
}

/** The colours a page uses most, ignoring near-white, near-black and greys. */
function colorsOf(html: string): string[] {
  const counts = new Map<string, number>();
  for (const m of html.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    let hex = m[1].toLowerCase();
    if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    if (spread < 24) continue;
    counts.set(`#${hex}`, (counts.get(`#${hex}`) ?? 0) + 1);
  }
  const theme = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{6})["']/i)?.[1]?.toLowerCase();
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  return [...new Set([theme, ...top].filter((c): c is string => Boolean(c)))].slice(0, 8);
}

export interface PageImage {
  url: string;
  alt: string;
  /** Words that follow the image on the page, to tell what it shows. */
  context: string;
}

/** The content photos on a page (not icons or logos), with the words around each. */
export function pageImages(html: string, base: URL): PageImage[] {
  const out: PageImage[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const get = (name: string) => tag.match(new RegExp(`\\s${name}=["']([^"']*)["']`, "i"))?.[1] ?? "";
    let src = get("src") || get("data-src");
    if (!src || src.startsWith("data:")) continue;
    src = src.replace(/&amp;/g, "&");
    let url: URL;
    try {
      url = new URL(src, base);
      // Next.js image URLs wrap the real file; take it at full size.
      if (url.pathname === "/_next/image" && url.searchParams.get("url")) url = new URL(url.searchParams.get("url")!, base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || /\.(svg|gif|ico)(\?|$)/i.test(url.pathname) || /logo|icon|favicon|sprite|avatar|badge|flag/i.test(url.pathname + get("class"))) continue;
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    const after = html.slice(m.index! + tag.length, m.index! + tag.length + 1500);
    out.push({ url: url.href, alt: get("alt").slice(0, 160), context: textOf(after).slice(0, 160) });
    if (out.length >= 40) break;
  }
  return out;
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "what_they_sell", "products", "audience", "tone", "market", "industry", "differentiator", "words_use", "colors", "catalog"],
  properties: {
    name: { type: "string" },
    what_they_sell: { type: "string" },
    products: { type: "string" },
    audience: { type: "string" },
    tone: { type: "string" },
    market: { type: "string" },
    industry: { type: "string" },
    differentiator: { type: "string" },
    words_use: { type: "string" },
    colors: { type: "array", items: { type: "string" } },
    catalog: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "description", "images"],
        properties: { name: { type: "string" }, description: { type: "string" }, images: { type: "array", items: { type: "number" } } },
      },
    },
  },
};

/** What reading a website returns: the brand facts, plus a logo when one was found or made. */
export type WebsiteRead = BrandFacts & {
  logo: FoundLogo | null;
  /** What the business sells, each with the addresses of the photos that show it. */
  catalog: { name: string; description: string; imageUrls: string[] }[];
};

/** Read a business website and describe the brand. Links found on the page fill the social accounts. */
export async function readWebsite(raw: string): Promise<WebsiteRead> {
  const url = publicUrl(raw);
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ContentCreatorBot/1.0)", Accept: "text/html" },
    redirect: "follow",
    signal: AbortSignal.timeout(20000),
  }).catch(() => {
    throw new Error("The website did not answer. Check the address.");
  });
  if (!res.ok) throw new Error(`The website answered ${res.status}.`);
  const html = (await res.text()).slice(0, 2_000_000);

  const social: Partial<BrandFacts> = {};
  for (const [key, re] of SOCIAL) {
    const m = html.match(re);
    if (m) (social as Record<string, string>)[key] = m[0].replace(/["'<>].*$/, "");
  }
  // Colours: what the theme names on purpose (--primary, --accent...), then what the page uses most, then the logo's own.
  const css = await siteCss(html, url).catch(() => "");
  const named = namedColors(css);
  const found = [...new Set([...colorsOf(html), ...frequentColors(css)])].slice(0, 10);
  // See the site as a visitor does: a screenshot for the AI, and the logo cut out of the header.
  const shot = await shootSite(url.href);
  const logo: FoundLogo | null = shot?.logo
    ? { png: shot.logo.png, source: shot.logo.kind === "text" ? "text" : "image" }
    : await findLogo(html, url).catch(() => null);
  const fromLogo = logo ? await logoColors(logo.png).catch(() => []) : [];
  const images = pageImages(html, url);
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? "";
  const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? "";
  const text = textOf(html).slice(0, 14000);

  if (!secret("openai")) throw new Error("Reading a website needs an OpenAI key.");
  const ai = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret("openai")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_CAPTION_MODEL ?? "gpt-5.4-mini",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
            `Describe this business for a social media content team, from its website ${url.href}.\n` +
            (shot ? "A screenshot of the top of the website is attached. Use it to see the brand's look and colours as a visitor does.\n" : "") +
            `Page title: ${title}\nMeta description: ${description}\n` +
            `Colours the site's theme defines by name: ${named.map((c) => `${c.name} ${c.hex}`).join(", ") || "none found"}\n` +
            `Other colours used on the site, most used first: ${found.join(", ") || "none found"}\n` +
            `Colours in its logo: ${fromLogo.join(", ") || "no logo image found"}\n\nPage text:\n${text}\n\n` +
            "Fill each field in one plain sentence or a short list, in English. `name`: the business name. `what_they_sell`: products or services in one line. " +
            "`products`: the main products or services, comma separated, with prices if shown. `audience`: who buys. `tone`: how the brand sounds, three or four words. " +
            "`market`: country or region served. `industry`: one or two words. `differentiator`: in one sentence, what sets this business apart from others like it, as the site itself claims. `words_use`: up to eight short words or phrases the site repeats that capture its voice, comma separated, quoted exactly. `colors`: up to four brand colours as #rrggbb, taken from the colours listed above or seen in the screenshot, the most important first; prefer the theme's primary, secondary and accent and the logo's colours, and include the background only when it is a distinct brand colour rather than plain white. " +
            "`catalog`: the separate things this business sells that a social post could be about (products, rooms, services, packages), up to 8, the most important first; " +
            "for each, `name`, a one-line `description` of how it looks and what it is, and `images`: the numbers of the photos below that show it (up to 3, only photos that clearly show it; an empty list when none does). " +
            "Write an empty string for anything the page does not show; never guess.\n\n" +
            `Photos on the page:\n${images.map((im, i) => `${i}. alt: "${im.alt}" | text after it: "${im.context}"`).join("\n") || "none"}`,
            },
            ...(shot ? [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${shot.screenshot.toString("base64")}`, detail: "low" } }] : []),
          ],
        },
      ],
      response_format: { type: "json_schema", json_schema: { name: "brand", strict: true, schema: SCHEMA } },
    }),
  });
  const json = (await ai.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!ai.ok) throw new Error(`OpenAI could not read the website: ${json.error?.message ?? ai.status}`);
  const facts = JSON.parse(json.choices?.[0]?.message?.content ?? "{}") as BrandFacts;
  let colors = (facts.colors ?? []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).map((c) => c.toLowerCase());
  if (!colors.length) {
    colors = [...new Set([...named.filter((c) => ["primary", "secondary", "accent", "brand"].includes(c.name)).map((c) => c.hex), ...fromLogo])].slice(0, 4);
  }
  // No logo image on the site: make a text logo from its name, in its main colour, to replace later.
  const navName = html.match(/<a\b[^>]*href=["']\/["'][^>]*>([^<]{1,30})<\/a>/i)?.[1]?.trim();
  const finalLogo: FoundLogo | null =
    logo ?? { png: await wordmark(navName || facts.name || title.split(/[|—-]/)[0], colors[0] ?? "#16212c"), source: "wordmark" };
  return {
    ...facts,
    logo: finalLogo,
    catalog: ((facts as unknown as { catalog?: { name: string; description: string; images: number[] }[] }).catalog ?? [])
      .filter((c) => c.name?.trim())
      .slice(0, 8)
      .map((c) => ({
        name: c.name.trim().slice(0, 80),
        description: (c.description ?? "").trim().slice(0, 300),
        imageUrls: [...new Set((c.images ?? []).map((i) => images[i]?.url).filter((u) => Boolean(u)))].slice(0, 3),
      })),
    colors,
    instagram: social.instagram ?? "",
    facebook: social.facebook ?? "",
    tiktok: social.tiktok ?? "",
    linkedin: social.linkedin ?? "",
  };
}

/** The brand as a few lines for an AI prompt, or empty when there is no brand yet. */
export function brandBrief(b: Brand | null): string {
  if (!b) return "";
  return [
    b.name && `Business: ${b.name}${b.industry ? ` (${b.industry})` : ""}.`,
    b.what_they_sell && `Sells: ${b.what_they_sell}`,
    b.audience && `Audience: ${b.audience}`,
    b.tone && `Tone of voice: ${b.tone}`,
    b.market && `Market: ${b.market}`,
    b.differentiator && `What sets it apart: ${b.differentiator}`,
    b.words_use && `Words and phrases it likes to use: ${b.words_use}`,
    b.words_avoid && `Never say: ${b.words_avoid}`,
    b.competitors && `Competitors (never name them): ${b.competitors}`,
  ]
    .filter(Boolean)
    .join("\n");
}
