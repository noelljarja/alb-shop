/**
 * Daily maintenance. Runs on the Hostinger server (it needs the database), from hPanel cron:
 *   node --env-file=/home/USER/domains/DOMAIN/public_html/.env /home/USER/domains/DOMAIN/public_html/worker-dist/maintenance.js
 * It does not sort products: the cron may run an older copy of the code, which would undo newer category
 * rules. The daily categorize.yml run does that through the website.
 * Locally: `npm run maintenance`. Each task runs on its own, so one failure does not stop the rest.
 */
import "dotenv/config";
import {
  pruneOldData,
  recoverExpiredLeases,
  refreshExchangeRates,
  refreshHighlights,
  refreshPricesInAll,
  refreshProductCounts,
} from "@/lib/maintenance";

const startedAt = Date.now();
let failures = 0;

async function task(name: string, fn: () => Promise<unknown>) {
  const t = Date.now();
  try {
    const result = await fn();
    console.log(`✔ ${name} (${Date.now() - t} ms)${result !== undefined ? ": " + JSON.stringify(result) : ""}`);
  } catch (err) {
    failures++;
    console.error(`✖ ${name}: ${(err as Error).message}`);
  }
}

async function main() {
  console.log(`Maintenance started ${new Date().toISOString()}`);
  await task("recover expired leases", recoverExpiredLeases);
  await task("exchange rates", refreshExchangeRates);
  await task("prices in Lek", refreshPricesInAll);
  await task("highlight scores", () => refreshHighlights());
  await task("prune old data", pruneOldData);
  await task("product counts", refreshProductCounts);
  console.log(`Maintenance finished in ${((Date.now() - startedAt) / 1000).toFixed(1)} s, ${failures} failure(s)`);
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
