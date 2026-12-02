import "server-only";
import fs from "node:fs";
import type { Browser } from "puppeteer-core";

// Opening a website in a real (headless) browser, to see it the way a visitor does:
// a screenshot of the first screen for the AI to look at, and the logo cut out of the header.
// On Vercel the browser comes from @sparticuz/chromium; on a PC, from an installed Chrome or Edge.

const LOCAL_BROWSERS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

async function launch(): Promise<Browser> {
  const puppeteer = (await import("puppeteer-core")).default;
  const local = LOCAL_BROWSERS.find((p) => p && fs.existsSync(p));
  if (local && !process.env.VERCEL) {
    return puppeteer.launch({ executablePath: local, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
  }
  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({
    executablePath: await chromium.executablePath(),
    args: [...chromium.args, "--hide-scrollbars"],
    headless: true,
  });
}

export interface SiteShot {
  /** The first screen of the page, as a JPEG, for the AI to look at. */
  screenshot: Buffer;
  /** The logo, cut out of the header on a transparent background. */
  logo: { png: Buffer; kind: "image" | "text" } | null;
}

/** Marks the most likely logo element with data-cc-logo and says what it is. Runs in the page. */
function markLogo(): "image" | "text" | null {
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width >= 16 && r.height >= 10 && r.top < 260 && r.bottom > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
  };
  const hint = (el: Element) => /logo|brand/i.test(`${el.getAttribute("class") ?? ""} ${el.id} ${el.getAttribute("alt") ?? ""} ${el.getAttribute("src") ?? ""} ${el.getAttribute("aria-label") ?? ""}`);
  const top = document.querySelectorAll("header, nav, [role=banner], body > div:first-child");
  const scope = top.length ? Array.from(top) : [document.body];
  const all = scope.flatMap((s) => Array.from(s.querySelectorAll("img, svg, a, span, div")));

  // 1. An image or drawing marked as the logo, or inside a link to the home page.
  const pictures = all.filter((el) => (el.tagName === "IMG" || el.tagName === "svg") && visible(el));
  const homeLink = (el: Element) => {
    const a = el.closest("a");
    if (!a) return false;
    const href = a.getAttribute("href") ?? "";
    return href === "/" || href === "./" || href === location.origin || href === location.origin + "/" || href === "#" || href === "#top";
  };
  const big = (el: Element) => el.getBoundingClientRect().width >= 28;
  const pic = pictures.find((el) => hint(el) || hint(el.parentElement ?? el)) ?? pictures.find((el) => homeLink(el) && big(el));
  if (pic) {
    pic.setAttribute("data-cc-logo", "");
    return "image";
  }
  // 2. Text in a link to the home page, or text marked as the logo: a wordmark.
  const words = all.filter((el) => el.tagName !== "svg" && el.tagName !== "IMG" && visible(el) && (el.textContent ?? "").trim().length > 0 && (el.textContent ?? "").trim().length <= 40);
  const text = words.find((el) => el.tagName === "A" && homeLink(el)) ?? words.find((el) => hint(el) && el.children.length === 0);
  if (text) {
    text.setAttribute("data-cc-logo", "");
    return "text";
  }
  return null;
}

/** Open a page, take a screenshot of its first screen, and cut its logo out of the header. */
export async function shootSite(url: string): Promise<SiteShot | null> {
  let browser: Browser | null = null;
  try {
    browser = await launch();
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 3 });
    await page.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36");
    await page.goto(url, { waitUntil: "networkidle2", timeout: 25000 }).catch(() => {});
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    await new Promise((r) => setTimeout(r, 800));
    const screenshot = Buffer.from(await page.screenshot({ type: "jpeg", quality: 70 }));

    const kind = await page.evaluate(markLogo);
    let logo: SiteShot["logo"] = null;
    if (kind) {
      // Hide everything except the logo, with no backgrounds, so it comes out on transparency.
      await page.addStyleTag({
        content: `*, *::before, *::after { visibility: hidden !important; background-color: transparent !important; background-image: none !important; box-shadow: none !important; }
          html, body { background: transparent !important; }
          [data-cc-logo], [data-cc-logo] * { visibility: visible !important; }
          [data-cc-logo] { text-shadow: none !important; }`,
      });
      const el = await page.$("[data-cc-logo]");
      if (el) {
        const shot = await el.screenshot({ type: "png", omitBackground: true }).catch(() => null);
        if (shot) logo = { png: Buffer.from(shot), kind };
      }
    }
    return { screenshot, logo };
  } catch (e) {
    console.error("site screenshot failed:", e instanceof Error ? e.message : e);
    return null;
  } finally {
    await browser?.close().catch(() => {});
  }
}
