import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CategoryWithCount, ShopOverview } from "@/lib/queries";
import { catName } from "@/lib/format";
import { ProductCard } from "./ProductCard";
import { CountryBadge, ShopLogo } from "./ShopLogo";

export function ShopCard({ shop, categories }: { shop: ShopOverview; categories: Map<number, CategoryWithCount> }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <article className="flex flex-col rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-center gap-3">
        <ShopLogo src={shop.logoUrl} name={shop.name} size={40} />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-semibold">
            <Link href={`/shop/${shop.slug}`} className="truncate hover:text-secondary-deep">{shop.name}</Link>
            <CountryBadge country={shop.country} label={t(`countries.${shop.country}`)} />
          </h3>
          <p className="text-xs text-stone-500">{t("shop.products", { count: shop.productCount })}</p>
        </div>
        <Link href={`/shop/${shop.slug}`} className="shrink-0 text-sm font-medium text-secondary-deep hover:underline">→</Link>
      </div>
      {shop.topCategories.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {shop.topCategories.map((c) => {
            const cat = categories.get(c.id);
            if (!cat) return null;
            return (
              <Link key={c.id} href={`/shop/${shop.slug}?category=${cat.slug}`} className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-700 hover:bg-secondary/10 hover:text-secondary-deep">
                {catName(cat, locale)}
              </Link>
            );
          })}
        </div>
      )}
      {shop.highlights.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {shop.highlights.slice(0, 4).map((p) => (
            <ProductCard key={p.id} p={p} showShop={false} from={{ src: "home" }} />
          ))}
        </div>
      )}
    </article>
  );
}
