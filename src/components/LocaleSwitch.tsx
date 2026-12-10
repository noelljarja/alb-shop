"use client";
import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/navigation";

export function LocaleSwitch({ label }: { label: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const search = useSearchParams();
  const other = locale === "sq" ? "en" : "sq";
  const query = Object.fromEntries(search.entries());
  return (
    <Link href={{ pathname, query }} locale={other} className="rounded-md border border-stone-200 px-2 py-1 text-xs font-medium hover:border-red-300 hover:text-red-700">
      {label}
    </Link>
  );
}
