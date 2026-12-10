"use client";
import { useEffect } from "react";

type Props = { kind: "home" | "category" | "shop" | "search" | "other"; pageKey?: string; q?: string; results?: number };

/**
 * Counts one page view (cookieless; see lib/tracking.ts). Rendered once per page,
 * so it runs in the browser only: prefetches and crawlers are not counted.
 */
// Last view sent, so a re-render (or React's double effects in development) does not count twice.
let lastSent = { body: "", at: 0 };

export function TrackPage({ kind, pageKey = "", q, results }: Props) {
  useEffect(() => {
    const body = JSON.stringify({ kind, key: pageKey, q, results, path: location.pathname + location.search });
    if (body === lastSent.body && Date.now() - lastSent.at < 3000) return;
    lastSent = { body, at: Date.now() };
    try {
      if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) {
        void fetch("/api/track", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
      }
    } catch {
      /* never break the page over statistics */
    }
  }, [kind, pageKey, q, results]);
  return null;
}
