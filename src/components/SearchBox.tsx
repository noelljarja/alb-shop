import { useLocale, useTranslations } from "next-intl";
import { getPathname } from "@/i18n/navigation";

/** Plain GET form, works without JavaScript. */
export function SearchBox({
  defaultValue,
  compact = false,
}: {
  defaultValue?: string;
  compact?: boolean;
}) {
  const t = useTranslations("search");
  const locale = useLocale();
  return (
    <form
      action={getPathname({ href: "/search", locale })}
      method="get"
      role="search"
      className="relative flex w-full"
    >
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={t("placeholder")}
        aria-label={t("placeholder")}
        className={`w-full rounded-l-xl border border-r-0 bg-white px-4 outline-none transition focus:ring-2 ${compact ? "border-stone-300 py-2 text-sm focus:border-primary focus:ring-secondary/25" : "border-transparent py-3.5 text-base focus:ring-secondary/40"}`}
      />
      <button
        type="submit"
        className={`rounded-r-xl font-medium transition ${compact ? "bg-primary px-4 text-sm text-white hover:bg-primary-deep" : "bg-primary px-6 font-semibold text-white hover:bg-secondary-deep"}`}
      >
        {t("button")}
      </button>
    </form>
  );
}
