import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LocaleSwitch } from "./LocaleSwitch";
import { SearchBox } from "./SearchBox";
import { HeaderSearch } from "./HeaderSearch";
import { ConsentLink } from "./Analytics";

export function Header({ q }: { q?: string }) {
  const t = useTranslations();
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link
          href="/"
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink"
        >
          {/* Barcode mark, same as public/brand/logo-icon.svg without the background */}
          <svg aria-hidden viewBox="18 30 93 68" className="h-7 w-[2.4rem]">
            <g fill="#161414">
              <rect x="26" y="30" width="10" height="68" />
              <rect x="42" y="30" width="5" height="68" />
              <rect x="53" y="30" width="14" height="68" />
              <rect x="73" y="30" width="5" height="68" />
              <rect x="84" y="30" width="5" height="68" />
            </g>
            <rect x="95" y="30" width="8" height="68" fill="#FE6337" />
            {/* Scanner line */}
            <rect x="18" y="58" width="93" height="12" rx="6" fill="#FE6337" fillOpacity=".25" />
            <rect x="18" y="62" width="93" height="4" rx="2" fill="#FE6337" />
          </svg>
          <span>{t("site.name")}</span>
        </Link>
        <HeaderSearch>
          <SearchBox defaultValue={q} compact />
        </HeaderSearch>
        <nav className="ml-auto flex items-center gap-4 text-sm text-stone-600">
          <Link href="/shops" className="hover:text-secondary-deep">
            {t("nav.shops")}
          </Link>
          <Link
            href="/suggest"
            className="hidden hover:text-secondary-deep sm:inline"
          >
            {t("nav.suggest")}
          </Link>
          <LocaleSwitch label={t("nav.language")} />
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  const t = useTranslations();
  return (
    <footer className="mt-16 bg-white">
      <div aria-hidden className="grid h-1.5 grid-cols-1">
        <span className="bg-ink" />
      </div>
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-sm text-stone-500 md:flex-row md:items-center md:justify-between">
        <p>
          <span className="font-semibold text-stone-700">{t("site.name")}</span>{" "}
          · {t("footer.disclaimer")}
        </p>
        <nav className="flex gap-4">
          <Link href="/shops" className="hover:text-secondary-deep">
            {t("nav.shops")}
          </Link>
          <Link href="/suggest" className="hover:text-secondary-deep">
            {t("nav.suggest")}
          </Link>
          <Link href="/about" className="hover:text-secondary-deep">
            {t("nav.about")}
          </Link>
          <ConsentLink />
        </nav>
      </div>
    </footer>
  );
}
