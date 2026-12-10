import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { githubConfigured } from "@/lib/github";
import { saveSettings } from "../../actions";
import { button, Card, Flash, input, timeAgo } from "../../ui";
import { SubmitButton } from "@/app/admin/SubmitButton";

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [rates, [optOut]] = await Promise.all([
    db.select().from(schema.exchangeRates),
    db.select().from(schema.settings).where(eq(schema.settings.key, "optOutDomains")),
  ]);
  const rate = Object.fromEntries(rates.map((r) => [r.currency, r]));
  return (
    <>
      <h1 className="text-xl font-bold">Settings</h1>
      <Flash msg={sp.msg} />
      <form action={saveSettings} className="space-y-4">
        <Card title="Exchange rates (1 unit = ? Lek)">
          <p className="mb-3 text-stone-500">Refreshed daily by the maintenance job unless marked manual. Used for the approximate Lek price and price filters.</p>
          <div className="grid gap-3 md:grid-cols-4">
            {["EUR", "USD", "MKD", "GBP"].map((c) => (
              <label key={c} className="block">
                <span className="mb-1 block font-medium">{c}</span>
                <input name={`rate_${c}`} defaultValue={rate[c]?.rateToAll ?? ""} className={input} />
                <span className="mt-1 flex items-center gap-1 text-xs text-stone-500">
                  <input type="checkbox" name={`manual_${c}`} defaultChecked={rate[c]?.manual} /> manual · updated {timeAgo(rate[c]?.updatedAt)}
                </span>
              </label>
            ))}
          </div>
        </Card>
        <Card title="Opt-out domains">
          <p className="mb-2 text-stone-500">Shops that asked not to be listed. They are paused and discovery skips them. One domain per line.</p>
          <textarea name="optOut" rows={4} defaultValue={((optOut?.value as string[]) ?? []).join("\n")} className={`${input} font-mono`} />
        </Card>
        <SubmitButton className={button} pendingLabel="Saving…">Save settings</SubmitButton>
      </form>
      <Card title="Integrations">
        <ul className="space-y-1 text-stone-600">
          <li>GitHub Actions dispatch (Sync now / Run discovery): <b>{githubConfigured() ? "configured" : "not configured"}</b> (GITHUB_TOKEN, GITHUB_REPO)</li>
          <li>Worker token: <b>{process.env.WORKER_TOKEN ? "set" : "missing"}</b> (WORKER_TOKEN, must match the GitHub secret)</li>
          <li>Search API for discovery: <b>{process.env.BRAVE_SEARCH_KEY ? "set here" : "set it as a GitHub secret (BRAVE_SEARCH_KEY)"}</b></li>
        </ul>
      </Card>
    </>
  );
}
