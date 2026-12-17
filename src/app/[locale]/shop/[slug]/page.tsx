import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getShopBySlug } from "@/lib/queries";
import { SearchView } from "@/components/SearchView";
import { CountryBadge, ShopLogo } from "@/components/ShopLogo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const shop = await getShopBySlug(slug);
  return shop ? { title: shop.name, alternates: { languages: { sq: `/shop/${slug}`, en: `/en/shop/${slug}` } } } : {};
}

export default async function ShopPage({ params, searchParams }: { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const shop = await getShopBySlug(slug);
  if (!shop) notFound();
  const t = await getTranslations();
  const description = locale === "en" ? shop.descriptionEn ?? shop.descriptionSq : shop.descriptionSq ?? shop.descriptionEn;
  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-stone-200 bg-white p-5">
        <ShopLogo src={shop.logoUrl} name={shop.name} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            {shop.name} <CountryBadge country={shop.country} label={t(`countries.${shop.country}`)} />
          </h1>
          <p className="text-sm text-stone-500">
            {t("shop.products", { count: shop.productCount })}
            {shop.lastSyncedAt && <> · {t("shop.lastUpdated", { date: shop.lastSyncedAt.toLocaleDateString(locale === "en" ? "en-GB" : "sq-AL") })}</>}
          </p>
          {description && <p className="mt-1 max-w-3xl text-sm text-stone-600">{description}</p>}
        </div>
        <a href={`${shop.url}?utm_source=kutablej&utm_medium=referral`} target="_blank" rel="noopener" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-deep">
          {t("shop.visit")} ↗
        </a>
      </div>
      <SearchView raw={await searchParams} path={`/shop/${slug}`} fixed={{ shop: slug }} />
    </div>
  );
}
