import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { detectShop, type DetectResult } from "@/scraper/detect";
import { HttpClient } from "@/scraper/http";
import { previewShop } from "@/lib/preview";
import { domainOf } from "@/shared/normalize";
import { addShop } from "../../../actions";
import { button, Card, input, PreviewTable } from "../../../ui";
import { ShopForm } from "../ShopForm";
import { SubmitButton } from "@/app/admin/SubmitButton";

export const maxDuration = 100;

/** Step 1: enter a URL. Step 2: auto-detect + preview, then confirm the form. */
export default async function NewShop({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { url } = await searchParams;
  let detected: DetectResult | null = null;
  let error: string | null = null;
  let existing: { id: number; name: string } | undefined;
  if (url) {
    try {
      [existing] = await db.select({ id: schema.shops.id, name: schema.shops.name }).from(schema.shops).where(eq(schema.shops.domain, domainOf(url.startsWith("http") ? url : `https://${url}`)));
      detected = await detectShop(new HttpClient({ delayMs: 200, timeoutMs: 20_000, retries: 0 }), url);
    } catch (err) {
      error = (err as Error).message;
    }
  }
  const preview = detected ? await previewShop({ url: detected.url, platform: detected.platform, needsBrowser: detected.needsBrowser, currency: detected.currency, adapterConfig: null }, 45_000) : null;

  return (
    <>
      <h1 className="text-xl font-bold">Add a shop</h1>
      <Card title="1. Shop address">
        <form className="flex gap-2">
          <input name="url" defaultValue={url} placeholder="https://dyqani.al" required className={`${input} max-w-lg`} />
          <SubmitButton className={button} pendingLabel="Detecting…">Detect</SubmitButton>
        </form>
        {error && <p className="mt-2 text-red-700">Could not reach the site: {error}</p>}
        {existing && (
          <p className="mt-2 text-amber-700">
            This domain is already listed as <a className="underline" href={`/admin/shops/${existing.id}`}>{existing.name}</a>.
          </p>
        )}
      </Card>
      {detected && (
        <>
          <Card title="2. What we detected">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 md:grid-cols-4">
              <dt className="text-stone-500">Platform</dt>
              <dd>{detected.platform}{detected.apiConfirmed ? " (API confirmed)" : ""}</dd>
              <dt className="text-stone-500">Albanian score</dt>
              <dd>{detected.languageScore}/100</dd>
              <dt className="text-stone-500">Currency</dt>
              <dd>{detected.currency}</dd>
              <dt className="text-stone-500">Country guess</dt>
              <dd>{detected.country}</dd>
              <dt className="text-stone-500">Shipping signals</dt>
              <dd className="col-span-3">
                {Object.entries(detected.shipping).filter(([, v]) => v).map(([k]) => k).join(", ") || "none"}
              </dd>
              <dt className="text-stone-500">Needs browser</dt>
              <dd>{detected.needsBrowser ? "yes" : "no"}</dd>
            </dl>
          </Card>
          <Card title={`3. Test preview (${preview?.adapter} adapter${preview ? `, ${(preview.ms / 1000).toFixed(1)}s` : ""})`}>
            {preview?.error && <p className="mb-2 text-amber-700">{preview.error}. You can still add the shop and configure the adapter on its page.</p>}
            {preview && preview.products.length > 0 && <PreviewTable products={preview.products} />}
          </Card>
          <Card title="4. Confirm and save">
            <ShopForm
              action={addShop}
              submitLabel="Add shop"
              values={{
                name: detected.name,
                url: detected.url,
                logoUrl: detected.logoUrl,
                country: detected.country,
                currency: detected.currency,
                platform: detected.platform,
                needsBrowser: detected.needsBrowser,
                featured: false,
                languageScore: detected.languageScore,
              }}
            />
          </Card>
        </>
      )}
    </>
  );
}
