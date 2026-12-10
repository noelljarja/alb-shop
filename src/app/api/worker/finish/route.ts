import { finishRequest } from "@/shared/api";
import { finishRun } from "@/lib/ingest";
import { workerRoute } from "@/lib/worker-route";

export const dynamic = "force-dynamic";
export const POST = workerRoute(finishRequest, finishRun);
