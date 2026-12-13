/**
 * Polite HTTP client: per-host delay, retries with backoff, timeouts, size cap.
 * robots.txt is read for its Sitemap and Crawl-delay lines only: the site links shoppers to the shops'
 * own product pages, so Disallow rules do not limit which public pages are read. Shops can opt out
 * (Admin -> Settings), and a shop that refuses requests (403, bot challenge) is left alone.
 * Uses the fetch built into Node 20+.
 */
import { gunzipSync } from "node:zlib";
import robotsParser from "robots-parser";

export const DEFAULT_USER_AGENT = `AlbShopBot/1.0 (+${process.env.SITE_URL ?? "https://example.com"}/about)`;
const BROWSER_LIKE_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const MAX_BODY_BYTES = 8 * 1024 * 1024;
/** Sitemaps may be up to 50 MB (unzipped) and are useless when cut short. */
export const MAX_SITEMAP_BYTES = 50 * 1024 * 1024;

export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
    message?: string,
  ) {
    super(message ?? `HTTP ${status} for ${url}`);
  }
}

export interface HttpResponse {
  status: number;
  url: string;
  text: string;
  headers: Headers;
}

export interface HttpClientOptions {
  userAgent?: string;
  /** Minimum gap between two requests to the same host */
  delayMs?: number;
  timeoutMs?: number;
  retries?: number;
}

type RobotsInfo = {
  getSitemaps(): string[];
  getCrawlDelay(ua?: string): number | undefined;
} | null;

/** Longest per-host gap we will slow down to after rate limiting or a robots Crawl-delay. */
const MAX_HOST_DELAY_MS = 15_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class HttpClient {
  readonly userAgent: string;
  private delayMs: number;
  private timeoutMs: number;
  private retries: number;
  private nextSlot = new Map<string, number>();
  /** Per-host gap raised by robots Crawl-delay or after HTTP 429 */
  private hostDelay = new Map<string, number>();
  private robots = new Map<string, Promise<RobotsInfo>>();
  requestCount = 0;

  constructor(opts: HttpClientOptions = {}) {
    this.userAgent = opts.userAgent ?? DEFAULT_USER_AGENT;
    this.delayMs = opts.delayMs ?? 1200;
    this.timeoutMs = opts.timeoutMs ?? 25_000;
    this.retries = opts.retries ?? 2;
  }

  setDelay(ms: number) {
    this.delayMs = ms;
  }

  /** Wait until this host may be contacted again (serialises requests per host). */
  private async throttle(host: string) {
    const now = Date.now();
    const slot = Math.max(now, this.nextSlot.get(host) ?? 0);
    this.nextSlot.set(host, slot + Math.max(this.delayMs, this.hostDelay.get(host) ?? 0));
    if (slot > now) await sleep(slot - now);
  }

  /** Slow down for a host for the rest of this client's life (after HTTP 429). */
  private backOffHost(host: string) {
    const current = Math.max(this.delayMs, this.hostDelay.get(host) ?? 0);
    this.hostDelay.set(host, Math.min(Math.max(current * 2, 3000), MAX_HOST_DELAY_MS));
  }

  /** Current gap between requests to a host, in ms. */
  delayFor(host: string): number {
    return Math.max(this.delayMs, this.hostDelay.get(host) ?? 0);
  }

  async getRobots(origin: string): Promise<RobotsInfo> {
    let p = this.robots.get(origin);
    if (!p) {
      p = (async () => {
        try {
          const res = await this.rawFetch(`${origin}/robots.txt`, "text/plain,*/*");
          if (res.status >= 400) return null;
          const robots = robotsParser(`${origin}/robots.txt`, res.text) as RobotsInfo;
          const crawlDelay = robots?.getCrawlDelay("AlbShopBot");
          if (crawlDelay && crawlDelay > 0) {
            const host = new URL(origin).host;
            this.hostDelay.set(host, Math.min(Math.max(this.hostDelay.get(host) ?? 0, crawlDelay * 1000), MAX_HOST_DELAY_MS));
          }
          return robots;
        } catch {
          return null;
        }
      })();
      this.robots.set(origin, p);
    }
    return p;
  }

  private async rawFetch(url: string, accept: string, maxBytes = MAX_BODY_BYTES): Promise<HttpResponse> {
    const host = new URL(url).host;
    await this.throttle(host);
    this.requestCount++;
    const res = await fetch(url, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: accept,
        "Accept-Language": "sq,en;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > maxBytes) {
      await res.body?.cancel();
      throw new Error(`Response too large (${len} bytes): ${url}`);
    }
    let bytes = Buffer.from(await res.arrayBuffer());
    // .xml.gz sitemaps arrive as files, so fetch does not unzip them.
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes, { maxOutputLength: maxBytes });
    const text = new TextDecoder().decode(bytes.subarray(0, maxBytes));
    return { status: res.status, url: res.url || url, text, headers: res.headers };
  }

  /**
   * GET with retries. Throws HttpError for 4xx/5xx after retries,
   * unless the status is listed in `okStatuses`.
   */
  async get(url: string, opts: { accept?: string; okStatuses?: number[]; maxBytes?: number } = {}): Promise<HttpResponse> {
    let lastErr: unknown;
    // Rate limits get a couple of extra, slower attempts.
    let maxAttempts = this.retries;
    for (let attempt = 0; attempt <= maxAttempts; attempt++) {
      try {
        const res = await this.rawFetch(url, opts.accept ?? BROWSER_LIKE_ACCEPT, opts.maxBytes);
        if (res.status < 400 || opts.okStatuses?.includes(res.status)) return res;
        if (res.status === 429) {
          this.backOffHost(new URL(url).host);
          maxAttempts = this.retries + 2;
        }
        if (res.status === 429 || res.status >= 500) {
          const retryAfter = Number(res.headers.get("retry-after"));
          lastErr = new HttpError(res.status, url);
          if (attempt < maxAttempts) {
            await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 30) * 1000 : 2000 * 3 ** Math.min(attempt, 3));
            continue;
          }
        }
        throw new HttpError(res.status, url);
      } catch (err) {
        if (err instanceof HttpError && err.status < 500 && err.status !== 429) throw err;
        lastErr = err;
        if (attempt < maxAttempts) await sleep(2000 * 3 ** Math.min(attempt, 3));
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  async getJson<T = unknown>(url: string, opts: { okStatuses?: number[] } = {}): Promise<{ data: T; res: HttpResponse }> {
    const res = await this.get(url, { accept: "application/json", okStatuses: opts.okStatuses });
    const trimmed = res.text.trim();
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
      throw new Error(`Expected JSON from ${url}, got ${res.headers.get("content-type") ?? "unknown"}`);
    }
    return { data: JSON.parse(trimmed) as T, res };
  }
}

/** Signature used by adapters that need page HTML; either plain HTTP or a headless browser. */
export type HtmlFetcher = (url: string) => Promise<{ url: string; html: string }>;

export function httpHtmlFetcher(http: HttpClient): HtmlFetcher {
  return async (url) => {
    const res = await http.get(url);
    return { url: res.url, html: res.text };
  };
}
