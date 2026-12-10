import { claimRequest } from "@/shared/api";
import { claimShops } from "@/lib/ingest";
import { workerRoute } from "@/lib/worker-route";

export const dynamic = "force-dynamic";
export const POST = workerRoute(claimRequest, async (data) => ({ shops: await claimShops(data) }));
