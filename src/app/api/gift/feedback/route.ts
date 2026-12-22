import { z } from "zod";
import { FEEDBACK_REASONS, rateGiftChat } from "@/lib/gifts";
import { allow } from "@/lib/rate-limit";
import { visitorHash } from "@/lib/tracking";
import { parseBody } from "@/lib/worker-auth";

export const dynamic = "force-dynamic";

const body = z.object({
  id: z.uuid(),
  rating: z.union([z.literal(1), z.literal(-1)]),
  reason: z.enum(FEEDBACK_REASONS).optional(),
  message: z.string().trim().max(300).optional(),
});

/** 👍 or 👎 for an answer. Always 204, so a failure never bothers the visitor. */
export async function POST(req: Request) {
  const [data, bad] = await parseBody(req, body);
  if (bad) return bad;
  if (allow(`gift-rate:${visitorHash(req)}`, 20, 60_000)) await rateGiftChat(data).catch((err) => console.error("[gift] rating failed", err));
  return new Response(null, { status: 204 });
}
