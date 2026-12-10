import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

/** Returns an error response unless the request carries `Authorization: Bearer $WORKER_TOKEN`. */
export function checkWorkerAuth(req: Request): NextResponse | null {
  const expected = process.env.WORKER_TOKEN;
  if (!expected || expected.length < 32) {
    return NextResponse.json({ error: "WORKER_TOKEN is not configured on the server" }, { status: 503 });
  }
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

/** Parse a JSON body with a zod schema; returns [data, null] or [null, 400 response]. */
export async function parseBody<T>(
  req: Request,
  schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: unknown[] } } },
): Promise<[T, null] | [null, NextResponse]> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return [null, NextResponse.json({ error: "Invalid JSON" }, { status: 400 })];
  }
  const r = schema.safeParse(json);
  if (!r.success) return [null, NextResponse.json({ error: "Validation failed", issues: r.error.issues.slice(0, 10) }, { status: 400 })];
  return [r.data, null];
}
