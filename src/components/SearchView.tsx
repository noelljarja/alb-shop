import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getPathname } from "@/i18n/navigation";
import { getCategoryTree, searchProducts, type Country, type SearchParams } from "@/lib/queries";
import { catName, formatNumber, qs } from "@/lib/format";
import { ProductGrid } from "./ProductCard";
import { AutoSubmitSelect } from "./AutoSubmit";
import { SearchSuggestions } from "./SearchSuggestions";
import { TrackPage } from "./TrackPage";
import { CategoryIcon } from "./CategoryIcon";
import { FiltersDetails } from "./FiltersDetails";

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const num = (v: string | undefined) => (v && /^\d+(\.\d+)?$/.test(v) ? Number(v) : undefined);
const COUNTRIES = ["AL", "XK", "MK", "ME", "OT"] as const;
const SORTS = ["relevance", "newest", "price_asc", "price_desc", "popular"] as const;
export const PER_PAGE = [25, 50, 100, 150] as const;

export function parseSearchParams(raw: Raw): SearchParams {
  const country = first(raw.country)?.toUpperCase();
  const sort = first(raw.sort);
  return {
    q: first(raw.q)?.trim().slice(0, 120) || undefined,
    category: first(raw.category) || undefined,
    shop: first(raw.shop) || undefined,
    country: COUNTRIES.includes(country as Country) ? (country as Country) : undefined,
    minPrice: num(first(raw.min)),
    maxPrice: num(first(raw.max)),
    onSale: first(raw.sale) === "1",
    sort: SORTS.includes(sort as (typeof SORTS)[number]) ? (sort as SearchParams["sort"]) : undefined,
    page: num(first(raw.page)),
    pageSize: PER_PAGE.find((n) => String(n) === first(raw.per)),
  };
}

/**
 * Search results with filters. `path` is the page's own path ("/search", "/category/x", "/shop/y");
 * `fixed` holds the filter implied by the path, which is not shown as a filter.
 */
export async function SearchView({ raw, path, fixed = {} }: { raw: Raw; path: string; fixed?: Partial<SearchParams> }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const params = { ...parseSearchParams(raw), ...fixed };
  const [result, tree] = await Promise.all([searchProducts(params), getCategoryTree()]);
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const action = getPathname({ href: path, locale });

  // Current query without fixed params, for links. `action` already has the locale, so they are next/link.
  const current = {
    q: params.q,
    category: fixed.category ? undefined : params.category,
    shop: fixed.shop ? undefined : params.shop,
    country: params.country,
    min: params.minPrice,
    max: params.maxPrice,
    sale: params.onSale,
    sort: raw.sort ? params.sort : undefined,
    per: params.pageSize,
  };
  // Form fields keep what was typed; a new key gives them the values of the new address.
  const formKey = qs(current);
  const activeFilters = [
    current.category,
    current.shop,
    params.country,
    params.minPrice !== undefined || params.maxPrice !== undefined,
    params.onSale,
  ].filter(Boolean).length;
  const href = (over: Record<string, string | number | boolean | undefined>) => action + qs({ ...current, ...over, page: over.page });

  // Statistics: which kind of page this is, and where product clicks come from.
  const pageKind = fixed.category ? "category" : fixed.shop ? "shop" : "search";
  const pageKey = fixed.category ?? fixed.shop ?? "";
  const from = { src: pageKind, q: params.q } as const;

  // Roll category facet counts up to top-level categories.
  const topCounts = new Map<number, number>();
  for (const f of result.facets.categories) {
    const c = tree.byId.get(f.id);
    if (!c) continue;
    const topId = c.parentId ?? c.id;
    topCounts.set(topId, (topCounts.get(topId) ?? 0) + f.count);
  }
  const selectedCat = params.category ? [...tree.byId.values()].find((c) => c.slug === params.category) : undefined;
  const subFacets = selectedCat
    ? result.facets.categories
        .map((f) => ({ ...f, c: tree.byId.get(f.id) }))
        .filter((f) => f.c && f.c.parentId === (selectedCat.parentId ?? selectedCat.id))
        .sort((a, b) => b.c!.popularity - a.c!.popularity || b.count - a.count)
    : [];

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      {(result.page ?? 1) === 1 && (
        <TrackPage kind={pageKind} pageKey={pageKey} q={pageKind === "search" ? params.q : undefined} results={result.total} />
      )}
      <aside className="w-full shrink-0 lg:w-64">
        <FiltersDetails
          resetKey={formKey}
          summary={
            <h2>
              {t("search.filters")}
              {activeFilters > 0 && <span className="ml-1 text-primary"> ({activeFilters})</span>}
            </h2>
          }
        >
        <Form key={formKey} action={action} className="space-y-5">
          {params.q && <input type="hidden" name="q" value={params.q} />}
          {current.category && <input type="hidden" name="category" value={current.category} />}
          {current.shop && <input type="hidden" name="shop" value={current.shop} />}
          {current.sort && <input type="hidden" name="sort" value={current.sort} />}
          {current.per && <input type="hidden" name="per" value={current.per} />}

          {!fixed.category && (
            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("search.category")}</h3>
              <ul className="space-y-0.5">
                <li>
                  <Link prefetch={false} href={href({ category: undefined })} className={`block rounded px-2 py-1 hover:bg-stone-100 ${!params.category ? "font-semibold text-secondary-deep" : ""}`}>
                    {t("search.allCategories")}
                  </Link>
                </li>
                {tree.top
                  // tree.top is already ordered by popularity (most clicked first).
                  .filter((c) => topCounts.get(c.id))
                  .map((c) => (
                    <li key={c.id}>
                      <Link
                        prefetch={false}
                        href={href({ category: c.slug })}
                        className={`flex justify-between rounded px-2 py-1 hover:bg-stone-100 ${params.category === c.slug ? "font-semibold text-secondary-deep" : ""}`}
                      >
                        <span className="flex items-center gap-2"><CategoryIcon slug={c.slug} className="h-4 w-4 shrink-0 text-primary" />{catName(c, locale)}</span>
                        <span className="text-stone-400">{formatNumber(topCounts.get(c.id)!, locale)}</span>
                      </Link>
                      {selectedCat && (selectedCat.id === c.id || selectedCat.parentId === c.id) && subFacets.length > 0 && (
                        <ul className="ml-4 border-l border-stone-200 pl-2">
                          {subFacets.map((f) => (
                            <li key={f.id}>
                              <Link prefetch={false} href={href({ category: f.c!.slug })} className={`flex justify-between rounded px-2 py-0.5 hover:bg-stone-100 ${params.category === f.c!.slug ? "font-semibold text-secondary-deep" : ""}`}>
                                <span>{catName(f.c!, locale)}</span>
                                <span className="text-stone-400">{formatNumber(f.count, locale)}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {!fixed.shop && result.facets.shops.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("search.shop")}</h3>
              <ul className="max-h-64 space-y-0.5 overflow-y-auto">
                <li>
                  <Link prefetch={false} href={href({ shop: undefined })} className={`block rounded px-2 py-1 hover:bg-stone-100 ${!params.shop ? "font-semibold text-secondary-deep" : ""}`}>
                    {t("search.allShops")}
                  </Link>
                </li>
                {result.facets.shops.map((s) => (
                  <li key={s.id}>
                    <Link prefetch={false} href={href({ shop: s.slug })} className={`flex justify-between gap-2 rounded px-2 py-1 hover:bg-stone-100 ${params.shop === s.slug ? "font-semibold text-secondary-deep" : ""}`}>
                      <span className="truncate">{s.name}</span>
                      <span className="text-stone-400">{formatNumber(s.count, locale)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("search.country")}</span>
            <select name="country" defaultValue={params.country ?? ""} className="w-full rounded-md border border-stone-300 px-2 py-1.5">
              <option value="">{t("search.allCountries")}</option>
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>{t(`countries.${c}`)}</option>
              ))}
            </select>
          </label>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-500">{t("search.price")}</span>
            <div className="flex gap-2">
              <input name="min" inputMode="numeric" defaultValue={params.minPrice} placeholder={t("search.min")} className="w-full rounded-md border border-stone-300 px-2 py-1.5" />
              <input name="max" inputMode="numeric" defaultValue={params.maxPrice} placeholder={t("search.max")} className="w-full rounded-md border border-stone-300 px-2 py-1.5" />
            </div>
          </div>

          <label className="flex items-center gap-2">
            <input type="checkbox" name="sale" value="1" defaultChecked={params.onSale} className="accent-primary" /> {t("search.onSale")}
          </label>

          <div className="flex items-center gap-3">
            <button type="submit" className="rounded-md bg-primary px-3 py-1.5 font-medium text-white hover:bg-primary-deep">{t("search.apply")}</button>
            <Link prefetch={false} href={action + qs({ q: params.q })} className="text-stone-500 hover:text-secondary-deep">{t("search.clear")}</Link>
          </div>
        </Form>
        </FiltersDetails>
      </aside>

      <section data-results className="min-w-0 flex-1">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-600">
            {params.q && <span className="font-medium text-stone-800">{t("search.resultsFor", { q: params.q })} · </span>}
            {t("search.results", { count: result.total })}
          </p>
          <Form key={formKey} action={action} className="flex flex-wrap items-center gap-2 text-sm">
            {Object.entries({ ...current, sort: undefined, per: undefined }).map(([k, v]) =>
              v === undefined || v === false || v === "" ? null : <input key={k} type="hidden" name={k} value={v === true ? "1" : String(v)} />,
            )}
            <label htmlFor="sort" className="text-stone-500">{t("search.sort")}</label>
            <AutoSubmitSelect id="sort" name="sort" defaultValue={params.sort ?? (params.q ? "relevance" : "newest")} className="rounded-md border border-stone-300 bg-white px-2 py-1.5">
              {params.q && <option value="relevance">{t("search.sortRelevance")}</option>}
              <option value="newest">{t("search.sortNewest")}</option>
              <option value="price_asc">{t("search.sortPriceAsc")}</option>
              <option value="price_desc">{t("search.sortPriceDesc")}</option>
              <option value="popular">{t("search.sortPopular")}</option>
            </AutoSubmitSelect>
            <label htmlFor="per" className="ml-2 text-stone-500">{t("search.perPage")}</label>
            <AutoSubmitSelect id="per" name="per" defaultValue={String(result.pageSize)} className="rounded-md border border-stone-300 bg-white px-2 py-1.5">
              {PER_PAGE.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </AutoSubmitSelect>
            <noscript><button type="submit">{t("search.apply")}</button></noscript>
          </Form>
        </div>

        {params.q && result.page === 1 && (
          <Suspense key={formKey} fallback={null}>
            <SearchSuggestions params={params} total={result.total} hrefFor={(q) => href({ q })} />
          </Suspense>
        )}

        {result.items.length ? (
          <ProductGrid items={result.items} showShop={!fixed.shop} from={from} />
        ) : (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="font-medium text-stone-700">{t("search.noResults")}</p>
            <p className="mt-1 text-sm text-stone-500">{t("search.noResultsHint")}</p>
          </div>
        )}

        {pages > 1 && (
          <nav className="mt-8 flex items-center justify-center gap-4 text-sm">
            {result.page > 1 ? <Link prefetch={false} href={href({ page: result.page - 1 })} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:border-secondary">{t("search.prev")}</Link> : <span />}
            <span className="text-stone-500">{t("search.page", { page: result.page, pages })}</span>
            {result.page < pages ? <Link prefetch={false} href={href({ page: result.page + 1 })} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:border-secondary">{t("search.next")}</Link> : <span />}
          </nav>
        )}
      </section>
    </div>
  );
}
