import { useLocale, useTranslations } from "next-intl";
import type { ProductCard as Card } from "@/lib/queries";
import { formatPrice } from "@/lib/format";
import { ShopLogo } from "./ShopLogo";

/** Where a click came from, for statistics (see /out/[id]). */
export type ClickFrom = { src: "search" | "category" | "shop" | "home" | "other"; q?: string };

export function outHref(id: number, from?: ClickFrom) {
  if (!from) return `/out/${id}`;
  const p = new URLSearchParams({ src: from.src });
  if (from.q) p.set("q", from.q);
  return `/out/${id}?${p}`;
}

export function ProductCard({
  p,
  showShop = true,
  from,
}: {
  p: Card;
  showShop?: boolean;
  from?: ClickFrom;
}) {
  const t = useTranslations("product");
  const locale = useLocale();
  const current = p.salePrice ?? p.price;
  const onSale =
    p.salePrice != null && p.price != null && p.salePrice < p.price;
  const discount = onSale ? Math.round((1 - p.salePrice! / p.price!) * 100) : 0;
  return (
    <a
      href={outHref(p.id, from)}
      target="_blank"
      rel="noopener nofollow"
      className="group flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md"
      title={t("viewAt", { shop: p.shopName })}
    >
      <div className="relative aspect-square bg-stone-50">
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.imageUrl}
            alt={p.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain p-2 mix-blend-multiply"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl text-stone-300">
            🛍️
          </div>
        )}
        {onSale && discount > 0 && (
          <span className="absolute left-2 top-2 rounded-md bg-secondary px-1.5 py-0.5 text-xs font-bold text-white">
            -{discount}%
          </span>
        )}
        {!p.inStock && (
          <span className="absolute right-2 top-2 rounded-md bg-stone-800/80 px-1.5 py-0.5 text-xs text-white">
            {t("outOfStock")}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-medium leading-snug text-stone-800 group-hover:text-secondary-deep">
          {p.name}
        </h3>
        <div className="mt-auto pt-1">
          {current != null ? (
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold text-ink">
                {formatPrice(current, p.currency, locale)}
              </span>
              {onSale && (
                <span className="text-xs text-stone-400 line-through">
                  {formatPrice(p.price, p.currency, locale)}
                </span>
              )}
              {p.currency !== "ALL" && p.priceAll != null && (
                <span className="text-xs text-stone-500">
                  {t("approx", {
                    amount: formatPrice(p.priceAll, "ALL", locale),
                  })}
                </span>
              )}
            </div>
          ) : (
            <span className="text-sm text-stone-500">{t("noPrice")}</span>
          )}
        </div>
        {showShop && (
          <div className="mt-1 flex items-center gap-1.5 border-t border-stone-100 pt-2 text-xs text-stone-500">
            <ShopLogo src={p.shopLogo} name={p.shopName} size={16} />
            <span className="truncate">{p.shopName}</span>
          </div>
        )}
      </div>
    </a>
  );
}

export function ProductGrid({
  items,
  showShop = true,
  from,
}: {
  items: Card[];
  showShop?: boolean;
  from?: ClickFrom;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((p) => (
        <ProductCard key={p.id} p={p} showShop={showShop} from={from} />
      ))}
    </div>
  );
}
