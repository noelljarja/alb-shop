/**
 * Headless-browser HTML fetcher for shops that render products with JavaScript.
 * Only used by the GitHub Actions worker (Chromium is installed there with `npx playwright-core install chromium`).
 */
import type { HtmlFetcher, HttpClient } from "./http";
import { HttpError } from "./http";

type Browser = import("playwright-core").Browser;

let browserPromise: Promise<Browser> | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = import("playwright-core").then(({ chromium }) => 
      // BROWSER_CHANNEL=chrome uses an installed Chrome, for runs on a normal computer.
      chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || undefined }),
    );
  }
  return browserPromise;
}

export function browserHtmlFetcher(http: HttpClient, delayMs = 1500): HtmlFetcher {
  let last = 0;
  return async (url) => {
    const wait = last + delayMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const browser = await getBrowser();
    const context = await browser.newContext({ userAgent: http.userAgent, locale: "sq-AL" });
    try {
      const page = await context.newPage();
      // Skip heavy resources; only the DOM is needed.
      await page.route("**/*", (route) =>
        ["image", "media", "font"].includes(route.request().resourceType()) ? route.abort() : route.continue(),
      );
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
      if (res && res.status() >= 400) throw new HttpError(res.status(), url);
      // Wait for the page's own requests; chat widgets and trackers may never go quiet.
      await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
      return { url: page.url(), html: await page.content() };
    } finally {
      await context.close();
    }
  };
}

export async function closeBrowser() {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    await b?.close();
    browserPromise = null;
  }
}
