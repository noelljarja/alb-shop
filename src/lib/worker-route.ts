import { NextResponse } from "next/server";
import { IngestError } from "./ingest";
import { checkWorkerAuth, parseBody } from "./worker-auth";

/** Errors that mean the database cannot be reached or takes no more connections right now. */
const DB_DOWN = new Set([
  "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EPIPE", "ENOTFOUND", "EAI_AGAIN", "PROTOCOL_CONNECTION_LOST",
  "ER_CON_COUNT_ERROR", "ER_TOO_MANY_USER_CONNECTIONS", "ER_USER_LIMIT_REACHED", "ER_SERVER_SHUTDOWN",
]);

/**
 * What the worker is told about an unexpected error. Its logs are public, so a database error is only
 * named by its code: the full message holds the query and can name the database user.
 */
export function workerError(err: unknown): { status: number; error: string } {
  const e = err as { message?: string; code?: string; cause?: { code?: string; message?: string } };
  const code = e.cause?.code ?? e.code;
  // Which hourly limit it was, without the user name that stands next to it.
  const limit = code === "ER_USER_LIMIT_REACHED" ? /'(max_\w+)' resource/.exec(e.cause?.message ?? e.message ?? "")?.[1] : undefined;
  if (code && DB_DOWN.has(code)) return { status: 503, error: `Database unavailable (${code}${limit ? `: ${limit}` : ""})` };
  if (code) return { status: 500, error: `Database error (${code})` };
  return { status: 500, error: e.message?.startsWith("Failed query") ? "Database error" : (e.message ?? "Unknown error") };
}

/** Wrap a worker API handler: auth, zod validation, error mapping. */
export function workerRoute<T>(
  schema: Parameters<typeof parseBody<T>>[1],
  handler: (data: T) => Promise<unknown>,
) {
  return async (req: Request) => {
    const denied = checkWorkerAuth(req);
    if (denied) return denied;
    const [data, bad] = await parseBody<T>(req, schema);
    if (bad) return bad;
    try {
      return NextResponse.json(await handler(data));
    } catch (err) {
      if (err instanceof IngestError) return NextResponse.json({ error: err.message }, { status: err.status });
      console.error("[worker-api]", err);
      const { status, error } = workerError(err);
      return NextResponse.json({ error }, { status });
    }
  };
}
