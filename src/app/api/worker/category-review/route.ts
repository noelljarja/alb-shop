import { NextResponse } from "next/server";
import { applyReview, getReviewQueue } from "@/lib/category-review";
import { checkWorkerAuth } from "@/lib/worker-auth";
import { workerRoute } from "@/lib/worker-route";
import { categoryReviewRequest } from "@/shared/api";

export const dynamic = "force-dynamic";

/** What the AI category review should look at (usually little or nothing). */
export async function GET(req: Request) {
  const denied = checkWorkerAuth(req);
  if (denied) return denied;
  return NextResponse.json(await getReviewQueue());
}

/** Store the AI's answers and re-resolve the affected products. */
export const POST = workerRoute(categoryReviewRequest, applyReview);
