import { useLocale, useTranslations } from "next-intl";
import { getPathname } from "@/i18n/navigation";

/** Plain GET form, works without JavaScript. */
export function SearchBox({ defaultValue, compact = false }: { defaultValue?: string; compact?: boolean }) {
  const t = useTranslations("search");
  const locale = useLocale();
  return (
    <form action={getPathname({ href: "/search", locale })} method="get" role="search" className="relative flex w-full">
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={t("placeholder")}
        aria-label={t("placeholder")}
        className={`w-full rounded-l-xl border border-r-0 border-stone-300 bg-white px-4 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100 ${compact ? "py-2 text-sm" : "py-3.5 text-base"}`}
      />
      <button type="submit" className={`rounded-r-xl bg-red-600 font-medium text-white transition hover:bg-red-700 ${compact ? "px-4 text-sm" : "px-6"}`}>
        {t("button")}
      </button>
    </form>
  );
}
