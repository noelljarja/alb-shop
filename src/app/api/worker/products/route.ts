import { productsRequest } from "@/shared/api";
import { ingestProducts } from "@/lib/ingest";
import { workerRoute } from "@/lib/worker-route";

export const dynamic = "force-dynamic";
export const POST = workerRoute(productsRequest, ingestProducts);
