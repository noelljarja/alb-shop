import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCategoryTree, getShopOverview, getSiteStats, type Country } from "@/lib/queries";
import { catName, formatNumber, qs } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";
import { ShopCard } from "@/components/ShopCard";

export const dynamic = "force-dynamic";
const COUNTRIES: Country[] = ["AL", "XK", "MK", "ME"];

export default async function Home({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const country = COUNTRIES.includes(sp.country as Country) ? (sp.country as Country) : undefined;
  const category = sp.category || undefined;
  const t = await getTranslations();
  const loc = await getLocale();
  const [tree, stats, shops] = await Promise.all([getCategoryTree(), getSiteStats(), getShopOverview({ country, category, limit: 24 })]);
  const topCats = tree.top.filter((c) => c.count > 0);

  return (
    <div className="space-y-12">
      <section className="rounded-3xl bg-gradient-to-br from-red-600 to-red-800 px-6 py-12 text-white md:px-12 md:py-16">
        <h1 className="max-w-2xl text-3xl font-bold leading-tight md:text-4xl">{t("site.tagline")}</h1>
        <p className="mt-2 text-red-100">{t("home.stats", { products: formatNumber(stats.products, loc), shops: stats.shops })}</p>
        <div className="mt-6 max-w-2xl text-stone-900">
          <SearchBox />
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-bold">{t("home.categoriesTitle")}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {topCats.map((c) => (
            <Link key={c.id} href={`/category/${c.slug}`} className="group rounded-xl border border-stone-200 bg-white p-4 transition hover:border-red-300 hover:shadow-sm">
              <div className="text-2xl">{c.icon}</div>
              <div className="mt-2 font-medium group-hover:text-red-700">{catName(c, loc)}</div>
              <div className="text-xs text-stone-500">{t("search.results", { count: c.count })}</div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{t("home.shopsTitle")}</h2>
            <p className="text-sm text-stone-500">{t("home.shopsSubtitle")}</p>
          </div>
          <Link href="/shops" className="text-sm font-medium text-red-700 hover:underline">{t("home.viewAllShops")} →</Link>
        </div>
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          <span className="self-center text-stone-500">{t("home.filterCountry")}:</span>
          <Link href={`/${qs({ category })}`} className={`rounded-full border px-3 py-1 ${!country ? "border-red-600 bg-red-600 text-white" : "border-stone-300 bg-white hover:border-red-400"}`}>{t("home.all")}</Link>
          {COUNTRIES.map((c) => (
            <Link key={c} href={`/${qs({ country: c, category })}`} className={`rounded-full border px-3 py-1 ${country === c ? "border-red-600 bg-red-600 text-white" : "border-stone-300 bg-white hover:border-red-400"}`}>
              {t(`countries.${c}`)}
            </Link>
          ))}
        </div>
        <div className="mb-6 flex flex-wrap gap-2 text-sm">
          <span className="self-center text-stone-500">{t("home.filterCategory")}:</span>
          <Link href={`/${qs({ country })}`} className={`rounded-full border px-3 py-1 ${!category ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white hover:border-stone-500"}`}>{t("home.all")}</Link>
          {topCats.map((c) => (
            <Link key={c.id} href={`/${qs({ country, category: c.slug })}`} className={`rounded-full border px-3 py-1 ${category === c.slug ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white hover:border-stone-500"}`}>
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
