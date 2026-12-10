import { asPageKind, recordPageView, shouldCount } from "@/lib/tracking";

export const dynamic = "force-dynamic";

/**
 * Page-view beacon from the public site (see components/Tracker.tsx).
 * Body: { kind, key?, q?, results? }. Always answers 204 so it never shows errors to visitors.
 */
export async function POST(req: Request) {
  if (shouldCount(req)) {
    try {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const kind = asPageKind(body.kind);
      const key = typeof body.key === "string" ? body.key : "";
      const q = typeof body.q === "string" ? body.q : "";
      const results = Number.isFinite(Number(body.results)) ? Number(body.results) : -1;
      await recordPageView(req, kind, key, kind === "search" ? { q, results } : undefined);
    } catch (err) {
      console.error("[track] failed", err);
    }
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
