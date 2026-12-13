/** Scraper errors in words the admin can act on. */
import { HttpError } from "./http";

/** Plain HTTP found no products; a worker with a headless browser should try. */
export class NeedsBrowserError extends Error {}

const CAUSES: Record<string, string> = {
  CERT_HAS_EXPIRED: "the shop's security certificate has expired",
  ERR_TLS_CERT_ALTNAME_INVALID: "the shop's security certificate belongs to another domain",
  DEPTH_ZERO_SELF_SIGNED_CERT: "the shop's security certificate is self-signed",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "the shop's security certificate chain is incomplete",
  ENOTFOUND: "the domain does not exist (any more)",
  EAI_AGAIN: "the domain could not be looked up",
  ECONNREFUSED: "the shop's server refuses connections",
  ECONNRESET: "the shop's server closed the connection",
  ETIMEDOUT: "the shop's server did not answer",
  UND_ERR_CONNECT_TIMEOUT: "the shop's server did not answer",
};

export function describeError(err: unknown): string {
  const e = err as Error & { cause?: { code?: string; message?: string } };
  if (err instanceof HttpError && (err.status === 401 || err.status === 403)) {
    return `${err.message}: the shop refuses automated requests from this server`;
  }
  const code = e.cause?.code;
  if (code) return `${CAUSES[code] ?? e.message} (${code})`;
  return e.message ?? String(err);
}

/** Trouble that a later run may not have: rate limits, server errors, timeouts, dropped connections. */
export function isTemporary(err: unknown): boolean {
  if (err instanceof HttpError) return err.status === 429 || err.status >= 500;
  const e = err as Error;
  return e.name === "TimeoutError" || e.name === "AbortError" || /fetch failed|timeout/i.test(e.message ?? "");
}
