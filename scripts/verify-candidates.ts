/**
 * Build/refresh the seed list: verify a list of candidate domains and write the ones that pass.
 * Usage: npx tsx scripts/verify-candidates.ts data/seed-candidates.txt > report.json
 * Prints a JSON report to stdout ({passed, failed}); does not touch the database.
 */
import { readFileSync } from "node:fs";
import pLimit from "p-limit";
import { HttpClient } from "../src/scraper/http";
import { verifyCandidate } from "../src/discovery/verify";

async function main() {
  const file = process.argv[2];
  const lines = readFileSync(file, "utf8").split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim()).filter(Boolean);
  const http = new HttpClient({ delayMs: 500, timeoutMs: 20_000, retries: 1 });
  const limit = pLimit(8);
  const results = await Promise.all(
    lines.map((line) =>
      limit(async () => {
        const v = await verifyCandidate(http, line);
        console.error(`${v.ok ? "PASS" : "fail"} ${String(v.score).padStart(3)} ${line} ${v.detect?.platform ?? ""} ${v.reasons.join(",")} ${v.error ?? ""}`);
        return { input: line, ...v, detect: v.detect && { ...v.detect, shipping: undefined } };
      }),
    ),
  );
  console.log(JSON.stringify({ passed: results.filter((r) => r.ok), failed: results.filter((r) => !r.ok) }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
