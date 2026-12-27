import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { Camera } from "lucide-react";
import { getPathname, Link } from "@/i18n/navigation";

/** GET form: navigates without a full reload, and still works without JavaScript. */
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
    <Form
      action={getPathname({ href: "/search", locale })}
      role="search"
      className="relative flex w-full"
    >
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={t("placeholder")}
        aria-label={t("placeholder")}
        className={`w-full min-w-0 rounded-l-xl border border-r-0 bg-white px-4 outline-none transition focus:ring-2 ${compact ? "border-stone-300 py-2 text-sm focus:border-primary focus:ring-secondary/25" : "border-transparent py-3.5 text-base focus:ring-secondary/40"}`}
      />
      <Link
        href="/photo"
        aria-label={t("byPhoto")}
        title={t("byPhoto")}
        className={`-ml-px flex shrink-0 items-center border-y bg-white text-stone-500 transition hover:text-primary focus-visible:text-primary ${compact ? "border-stone-300 px-2.5" : "border-transparent px-2.5 sm:px-3.5"}`}
      >
        <Camera className={compact ? "h-5 w-5" : "h-6 w-6"} aria-hidden />
      </Link>
      <button
        type="submit"
        className={`rounded-r-xl font-medium transition ${compact ? "bg-primary px-4 text-sm text-white hover:bg-primary-deep" : "bg-primary px-4 font-semibold sm:px-6 text-white hover:bg-secondary-deep"}`}
      >
        {t("button")}
      </button>
    </Form>
  );
}
