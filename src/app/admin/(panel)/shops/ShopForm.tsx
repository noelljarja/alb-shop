import { PLATFORMS } from "@/db/schema";
import type { AdapterConfig } from "@/shared/types";
import { button, input } from "../../ui";
import { SubmitButton } from "@/app/admin/SubmitButton";

export interface ShopFormValues {
  name: string;
  url: string;
  slug?: string;
  logoUrl?: string | null;
  country: string;
  currency: string;
  platform: string;
  needsBrowser: boolean;
  featured: boolean;
  shipsToAl?: boolean;
  syncIntervalHours?: number;
  descriptionSq?: string | null;
  descriptionEn?: string | null;
  languageScore?: number | null;
  adapterConfig?: AdapterConfig | null;
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function ShopForm({ values, action, submitLabel, isEdit }: { values: ShopFormValues; action: (f: FormData) => Promise<void>; submitLabel: string; isEdit?: boolean }) {
  const cfg = values.adapterConfig ?? {};
  const sel = cfg.selectors;
  return (
    <form action={action} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Name"><input name="name" required defaultValue={values.name} className={input} /></Field>
        <Field label="Shop URL"><input name="url" required defaultValue={values.url} className={input} /></Field>
        {isEdit && <Field label="Slug (public URL /shop/…)" hint="English/ASCII; auto-generated from the name if empty"><input name="slug" defaultValue={values.slug} className={input} /></Field>}
        <Field label="Logo URL"><input name="logoUrl" defaultValue={values.logoUrl ?? ""} className={input} /></Field>
        <Field label="Country">
          <select name="country" defaultValue={values.country} className={input}>
            <option value="AL">Albania</option>
            <option value="XK">Kosovo</option>
            <option value="MK">North Macedonia</option>
            <option value="ME">Montenegro</option>
            <option value="OT">Other countries</option>
          </select>
        </Field>
        <Field label="Currency" hint="Used when the site doesn't state it (ALL, EUR, MKD)"><input name="currency" defaultValue={values.currency} className={input} /></Field>
        <Field label="Platform / adapter" hint="woocommerce & shopify use their product APIs; the others use sitemap + product pages (JSON-LD)">
          <select name="platform" defaultValue={values.platform} className={input}>
            {PLATFORMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>
        {isEdit && <Field label="Sync every (hours)"><input name="syncIntervalHours" type="number" min={1} defaultValue={values.syncIntervalHours ?? 24} className={input} /></Field>}
      </div>
      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2"><input type="checkbox" name="needsBrowser" defaultChecked={values.needsBrowser} /> Needs headless browser (JS-rendered site)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={values.featured} /> Featured on home page</label>
        {isEdit && <label className="flex items-center gap-2"><input type="checkbox" name="shipsToAl" defaultChecked={values.shipsToAl ?? true} /> Ships to Albania</label>}
      </div>
      {isEdit && (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Description (Albanian)"><textarea name="descriptionSq" rows={2} defaultValue={values.descriptionSq ?? ""} className={input} /></Field>
          <Field label="Description (English)"><textarea name="descriptionEn" rows={2} defaultValue={values.descriptionEn ?? ""} className={input} /></Field>
        </div>
      )}
      <input type="hidden" name="languageScore" value={values.languageScore ?? ""} />

      <details className="rounded-lg border border-stone-200 p-4" open={Boolean(sel || cfg.sitemapUrls || cfg.productUrlPattern)}>
        <summary className="cursor-pointer font-semibold">Adapter settings (optional)</summary>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Sitemap URLs (generic adapter)" hint="One per line. Default: robots.txt, then common sitemap paths, then a short crawl.">
            <textarea name="sitemapUrls" rows={2} defaultValue={cfg.sitemapUrls?.join("\n")} className={input} />
          </Field>
          <Field label="Product URL pattern (regex)" hint={"Only URLs matching this are treated as products, e.g. /product/ or \\.html$"}>
            <input name="productUrlPattern" defaultValue={cfg.productUrlPattern} className={input} />
          </Field>
          <Field label="Max pages per run" hint="Cap per worker run; the sync resumes next run"><input name="maxPagesPerRun" type="number" defaultValue={cfg.maxPagesPerRun} className={input} /></Field>
          <Field label="Delay between requests (ms)" hint="Default 1200"><input name="delayMs" type="number" defaultValue={cfg.delayMs} className={input} /></Field>
        </div>
        <h3 className="mb-2 mt-6 font-semibold">Custom selectors (manual integration)</h3>
        <p className="mb-3 text-xs text-stone-500">Fill these in to scrape listing pages directly with CSS selectors. Item, name and link are required. Use “:self” as link when the item itself is the &lt;a&gt;.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Listing URLs" hint="Category or 'all products' pages, one per line"><textarea name="listingUrls" rows={3} defaultValue={cfg.listingUrls?.join("\n")} className={input} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Item"><input name="sel_item" defaultValue={sel?.item} placeholder=".product" className={input} /></Field>
            <Field label="Name"><input name="sel_name" defaultValue={sel?.name} placeholder=".product-title" className={input} /></Field>
            <Field label="Link"><input name="sel_link" defaultValue={sel?.link} placeholder="a" className={input} /></Field>
            <Field label="Price"><input name="sel_price" defaultValue={sel?.price} placeholder=".price" className={input} /></Field>
            <Field label="Sale price"><input name="sel_salePrice" defaultValue={sel?.salePrice} className={input} /></Field>
            <Field label="Image"><input name="sel_image" defaultValue={sel?.image} placeholder="img" className={input} /></Field>
            <Field label="Next page link"><input name="sel_nextPage" defaultValue={sel?.nextPage} placeholder="a.next" className={input} /></Field>
            <Field label="Out-of-stock marker"><input name="sel_outOfStock" defaultValue={sel?.outOfStock} className={input} /></Field>
          </div>
        </div>
        <Field label="Advanced: full adapter config JSON (overrides the fields above when filled)">
          <textarea name="adapterConfigJson" rows={3} placeholder='{"apiBase": "https://shop.al/store"}' className={`${input} font-mono text-xs`} />
        </Field>
      </details>
      <SubmitButton className={button}>{submitLabel}</SubmitButton>
    </form>
  );
}
