import { NextResponse } from "next/server";
import { applyGiftReview, getGiftReview } from "@/lib/gift-learning";
import { checkWorkerAuth } from "@/lib/worker-auth";
import { workerError, workerRoute } from "@/lib/worker-route";
import { giftReviewRequest } from "@/shared/api";

export const dynamic = "force-dynamic";

/** Requests the gift helper handled badly, and what it knows. */
export async function GET(req: Request) {
  const denied = checkWorkerAuth(req);
  if (denied) return denied;
  try {
    return NextResponse.json(await getGiftReview());
  } catch (err) {
    console.error("[worker-api]", err);
    const { status, error } = workerError(err);
    return NextResponse.json({ error }, { status });
  }
}

/** Gemini's proposals. */
export const POST = workerRoute(giftReviewRequest, applyGiftReview);
