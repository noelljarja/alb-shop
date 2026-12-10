import { NextResponse } from "next/server";
import { IngestError } from "./ingest";
import { checkWorkerAuth, parseBody } from "./worker-auth";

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
      return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
  };
}
