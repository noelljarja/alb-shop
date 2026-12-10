import { shopInfoRequest } from "@/shared/api";
import { updateShopInfo } from "@/lib/ingest";
import { workerRoute } from "@/lib/worker-route";

export const dynamic = "force-dynamic";
export const POST = workerRoute(shopInfoRequest, updateShopInfo);
