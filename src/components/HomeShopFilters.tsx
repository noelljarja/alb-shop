"use client";
import { useOptimistic, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { qs } from "@/lib/format";

type Option = { value: string; label: string };
type Filter = { country?: string; category?: string };

const chip = "rounded-full border px-3 py-1 transition-colors";
const idle = "border-stone-300 bg-white hover:border-secondary";

/**
 * Country and category chips for the home page shop list. Navigates without scrolling to the top,
 * marks the clicked chip at once and dims the list (children) while the new one loads.
 * Each chip is still a real link, so it works without JavaScript and opens in a new tab.
 */
export function HomeShopFilters({
  country,
  category,
  countries,
  categories,
  labels,
  children,
}: Filter & {
  countries: Option[];
  categories: Option[];
  labels: { country: string; category: string; all: string; loading: string };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sel, setSel] = useOptimistic<Filter>({ country, category });

  const hrefOf = (f: Filter) => `/${qs({ country: f.country, category: f.category })}`;
  const go = (next: Filter) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Let modified clicks (new tab/window) behave like a normal link.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    startTransition(() => {
      setSel(next);
      router.push(hrefOf(next), { scroll: false });
    });
  };

  const row = (
    label: string,
    key: keyof Filter,
    options: Option[],
    active: string,
    className: string,
  ) => (
    <div className={`flex flex-wrap gap-2 text-sm ${className}`}>
      <span className="self-center text-stone-500">{label}:</span>
      {[{ value: "", label: labels.all }, ...options].map((o) => {
        const next = { ...sel, [key]: o.value || undefined };
        const on = (sel[key] ?? "") === o.value;
        return (
          <Link
            key={o.value || "all"}
            href={hrefOf(next)}
            onClick={go(next)}
            aria-current={on ? "true" : undefined}
            className={`${chip} ${on ? active : idle}`}
          >
            {o.label}
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      {row(labels.country, "country", countries, "border-primary bg-primary text-white", "mb-4")}
      {row(labels.category, "category", categories, "border-secondary bg-secondary text-white", "mb-6")}
      <div className="relative" aria-busy={pending || undefined}>
        <div className={`transition-opacity duration-200 ${pending ? "pointer-events-none opacity-40" : "opacity-100"}`}>
          {children}
        </div>
        {pending && (
          <div role="status" className="absolute inset-x-0 top-8 flex justify-center">
            <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm text-stone-600 shadow">
              <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              {labels.loading}
            </span>
          </div>
        )}
      </div>
    </>
  );
}
