import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LocaleSwitch } from "./LocaleSwitch";
import { SearchBox } from "./SearchBox";

export function Header({ q }: { q?: string }) {
  const t = useTranslations();
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-stone-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-sm text-white">DS</span>
          <span>{t("site.name")}</span>
        </Link>
        <div className="order-3 w-full md:order-none md:flex-1">
          <SearchBox defaultValue={q} compact />
        </div>
        <nav className="ml-auto flex items-center gap-4 text-sm text-stone-600">
          <Link href="/shops" className="hover:text-red-700">{t("nav.shops")}</Link>
          <Link href="/suggest" className="hidden hover:text-red-700 sm:inline">{t("nav.suggest")}</Link>
          <LocaleSwitch label={t("nav.language")} />
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  const t = useTranslations();
  return (
    <footer className="mt-16 border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-sm text-stone-500 md:flex-row md:items-center md:justify-between">
        <p>
          <span className="font-semibold text-stone-700">{t("site.name")}</span> · {t("footer.disclaimer")}
        </p>
        <nav className="flex gap-4">
          <Link href="/shops" className="hover:text-red-700">{t("nav.shops")}</Link>
          <Link href="/suggest" className="hover:text-red-700">{t("nav.suggest")}</Link>
          <Link href="/about" className="hover:text-red-700">{t("nav.about")}</Link>
        </nav>
      </div>
    </footer>
  );
}
