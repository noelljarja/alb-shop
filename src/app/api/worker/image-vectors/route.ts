import { NextResponse } from "next/server";
import { photosToRead, storeVectors } from "@/lib/image-search";
import { checkWorkerAuth } from "@/lib/worker-auth";
import { workerError, workerRoute } from "@/lib/worker-route";
import { imageVectorsRequest } from "@/shared/api";

export const dynamic = "force-dynamic";

/** Product photos the photo search does not know yet, after the given product id. */
export async function GET(req: Request) {
  const denied = checkWorkerAuth(req);
  if (denied) return denied;
  try {
    return NextResponse.json({ images: await photosToRead(Number(new URL(req.url).searchParams.get("after")) || 0) });
  } catch (err) {
    console.error("[worker-api]", err);
    const { status, error } = workerError(err);
    return NextResponse.json({ error }, { status });
  }
}

export const POST = workerRoute(imageVectorsRequest, storeVectors);
