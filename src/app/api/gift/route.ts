import { z } from "zod";
import { answerGift, recordGiftChat } from "@/lib/gifts";
import { allow } from "@/lib/rate-limit";
import { shouldCount, visitorHash } from "@/lib/tracking";
import { parseBody } from "@/lib/worker-auth";
import { TAG_IDS } from "@/shared/gifts";

export const dynamic = "force-dynamic";

const money = z.number().int().min(0).max(100_000_000);
const body = z.object({
  message: z.string().trim().min(1).max(300),
  locale: z.enum(["sq", "en"]),
  state: z
    .object({
      recipient: z.enum(TAG_IDS.recipient as [string, ...string[]]).optional(),
      gender: z.enum(["f", "m"]).optional(),
      age: z.tuple([z.number().int().min(0).max(120), z.number().int().min(0).max(120)]).optional(),
      interests: z.array(z.enum(TAG_IDS.interest as [string, ...string[]])).max(8),
      occasion: z.enum(TAG_IDS.occasion as [string, ...string[]]).optional(),
      min: money.optional(),
      max: money.optional(),
      asked: z.enum(["recipient", "age", "interests", "budget"]).optional(),
      shownPrice: z.number().min(0).max(100_000_000).optional(),
    })
    .optional(),
  shownIdeas: z.array(z.string().max(60)).max(200).default([]),
  shownProducts: z.array(z.number().int().positive()).max(300).default([]),
});

/** One message to the gift helper. Runs entirely here: nothing is sent to an AI while the visitor waits. */
export async function POST(req: Request) {
  const [data, bad] = await parseBody(req, body);
  if (bad) return bad;
  const who = visitorHash(req);
  if (!allow(`gift:${who}`, 20, 60_000)) return Response.json({ error: "busy" }, { status: 429 });
  try {
    const answer = await answerGift(data);
    // Bots and the admin's own tests do not belong in the statistics; the limits keep a script from filling the table.
    if (answer.outcome !== "nothing" && shouldCount(req) && allow(`gift-day:${who}`, 60, 86_400_000) && allow("gift-all", 5000, 86_400_000)) {
      await recordGiftChat(answer, data.locale).catch((err) => console.error("[gift] not recorded", err));
    }
    const { fellShort: _f, stored: _s, ...visible } = answer;
    return Response.json(visible, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[gift] failed", err);
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
