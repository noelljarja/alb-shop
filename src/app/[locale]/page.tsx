import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { TrackPage } from "@/components/TrackPage";
import { Link } from "@/i18n/navigation";
import {
  getCategoryTree,
  getShopOverview,
  getSiteStats,
  type Country,
} from "@/lib/queries";
import { catName, formatNumber, qs } from "@/lib/format";
import { tileClasses, tileSize } from "@/lib/masonry";
import { CategoryIcon } from "@/components/CategoryIcon";
import { SearchBox } from "@/components/SearchBox";
import { ShopCard } from "@/components/ShopCard";

export const dynamic = "force-dynamic";
const COUNTRIES: Country[] = ["AL", "XK", "MK", "ME", "OT"];

export default async function Home({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const country = COUNTRIES.includes(sp.country as Country)
    ? (sp.country as Country)
    : undefined;
  const category = sp.category || undefined;
  const t = await getTranslations();
  const loc = await getLocale();
  const [tree, stats, shops] = await Promise.all([
    getCategoryTree(),
    getSiteStats(),
    getShopOverview({ country, category, limit: 24 }),
  ]);
  const topCats = tree.top.filter((c) => c.count > 0);

  return (
    <div className="space-y-12">
      <TrackPage kind="home" />
      <section className="relative overflow-hidden rounded-3xl bg-ink px-6 py-12 text-white md:px-12 md:py-16">
        <div className="relative">
          <h1 className="max-w-2xl text-3xl font-bold leading-tight md:text-4xl">
            {t("site.tagline")}
          </h1>
          <p className="mt-2 font-medium text-white">
            {t("home.stats", {
              products: formatNumber(stats.products, loc),
              shops: stats.shops,
            })}
          </p>
          <div className="mt-6 max-w-2xl text-ink">
            <SearchBox />
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-bold">{t("home.categoriesTitle")}</h2>
        {/* Masonry: most-clicked categories first and biggest (see lib/masonry.ts) */}
        <div className="grid grid-flow-dense auto-rows-[7.5rem] grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {topCats.map((c, rank) => {
            const size = tileSize(rank);
            return (
              <Link
                key={c.id}
                href={`/category/${c.slug}`}
                className={`group flex flex-col justify-between overflow-hidden rounded-xl border border-stone-200 bg-white p-4 transition hover:border-primary hover:shadow-sm ${tileClasses(size, rank)}`}
              >
                <span
                  className={`flex items-center justify-center rounded-xl bg-canvas text-primary transition group-hover:bg-primary group-hover:text-white ${
                    size === "large" ? "h-16 w-16" : size === "wide" ? "h-12 w-12" : "h-10 w-10"
                  }`}
                >
                  <CategoryIcon slug={c.slug} className={size === "large" ? "h-9 w-9" : size === "wide" ? "h-7 w-7" : "h-5 w-5"} />
                </span>
                <div>
                  <div className={`font-medium leading-snug group-hover:text-primary-deep ${size === "large" ? "text-xl font-bold" : size === "wide" ? "text-lg font-semibold" : ""}`}>
                    {catName(c, loc)}
                  </div>
                  <div className="text-xs text-stone-500">{t("search.results", { count: c.count })}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{t("home.shopsTitle")}</h2>
            <p className="text-sm text-stone-500">{t("home.shopsSubtitle")}</p>
          </div>
          <Link
            href="/shops"
            className="text-sm font-medium text-secondary-deep hover:underline"
          >
            {t("home.viewAllShops")} →
          </Link>
        </div>
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          <span className="self-center text-stone-500">
            {t("home.filterCountry")}:
          </span>
          <Link
            href={`/${qs({ category })}`}
            className={`rounded-full border px-3 py-1 ${!country ? "border-primary bg-primary text-white" : "border-stone-300 bg-white hover:border-secondary"}`}
          >
            {t("home.all")}
          </Link>
          {COUNTRIES.map((c) => (
            <Link
              key={c}
              href={`/${qs({ country: c, category })}`}
              className={`rounded-full border px-3 py-1 ${country === c ? "border-primary bg-primary text-white" : "border-stone-300 bg-white hover:border-secondary"}`}
            >
              {t(`countries.${c}`)}
            </Link>
          ))}
        </div>
        <div className="mb-6 flex flex-wrap gap-2 text-sm">
          <span className="self-center text-stone-500">
            {t("home.filterCategory")}:
          </span>
          <Link
            href={`/${qs({ country })}`}
            className={`rounded-full border px-3 py-1 ${!category ? "border-secondary bg-secondary text-white" : "border-stone-300 bg-white hover:border-secondary"}`}
          >
            {t("home.all")}
          </Link>
          {topCats.map((c) => (
            <Link
              key={c.id}
              href={`/${qs({ country, category: c.slug })}`}
              className={`rounded-full border px-3 py-1 ${category === c.slug ? "border-secondary bg-secondary text-white" : "border-stone-300 bg-white hover:border-secondary"}`}
            >
              {catName(c, loc)}
            </Link>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shops.map((s) => (
            <ShopCard key={s.id} shop={s} categories={tree.byId} />
          ))}
        </div>
      </section>
    </div>
  );
}
