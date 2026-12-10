import { candidatesRequest } from "@/shared/api";
import { upsertCandidates } from "@/lib/ingest";
import { workerRoute } from "@/lib/worker-route";

export const dynamic = "force-dynamic";
export const POST = workerRoute(candidatesRequest, upsertCandidates);
