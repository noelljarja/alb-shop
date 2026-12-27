import { z } from "zod";
import { findByPhoto } from "@/lib/image-search";
import { allow } from "@/lib/rate-limit";
import { visitorHash } from "@/lib/tracking";
import { parseBody } from "@/lib/worker-auth";
import { vectorField } from "@/shared/api";

export const dynamic = "force-dynamic";

const body = z.object({ views: z.array(vectorField).min(1).max(3) });

/** Products that look like a photo. The photo stays with the visitor: only the numbers read from it arrive here. */
export async function POST(req: Request) {
  const [data, bad] = await parseBody(req, body);
  if (bad) return bad;
  if (!allow(`photo:${visitorHash(req)}`, 20, 60_000)) return Response.json({ error: "busy" }, { status: 429 });
  try {
    return Response.json({ products: await findByPhoto(data.views.map((v) => new Int8Array(Buffer.from(v, "base64")))) });
  } catch (err) {
    console.error("[photo]", err);
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
