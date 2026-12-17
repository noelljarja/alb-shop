import type { Metadata } from "next";
import { TrackPage } from "@/components/TrackPage";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCategoryTree, getShopOverview, type Country } from "@/lib/queries";
import { qs } from "@/lib/format";
import { ShopCard } from "@/components/ShopCard";

export const dynamic = "force-dynamic";
const COUNTRIES: Country[] = ["AL", "XK", "MK", "ME", "OT"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shops");
  return { title: t("title") };
}

export default async function ShopsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const country = COUNTRIES.includes(sp.country as Country) ? (sp.country as Country) : undefined;
  const t = await getTranslations();
  await getLocale();
  const [tree, shops] = await Promise.all([getCategoryTree(), getShopOverview({ country, category: sp.category, highlights: 4 })]);
  return (
    <div className="page-enter space-y-5">
      <TrackPage kind="other" pageKey="shops" />
      <div>
        <h1 className="text-2xl font-bold">{t("shops.title")}</h1>
        <p className="text-sm text-stone-500">{t("shops.subtitle", { count: shops.length })}</p>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/shops" className={`rounded-full border px-3 py-1 ${!country ? "border-primary bg-primary text-white" : "border-stone-300 bg-white"}`}>{t("home.all")}</Link>
        {COUNTRIES.map((c) => (
          <Link key={c} href={`/shops${qs({ country: c })}`} className={`rounded-full border px-3 py-1 ${country === c ? "border-primary bg-primary text-white" : "border-stone-300 bg-white hover:border-secondary"}`}>
            {t(`countries.${c}`)}
          </Link>
        ))}
      </div>
      <div data-results className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shops.map((s) => (
          <ShopCard key={s.id} shop={s} categories={tree.byId} />
        ))}
      </div>
    </div>
  );
}
