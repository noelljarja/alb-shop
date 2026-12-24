import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { SearchParams } from "@/lib/queries";
import { suggestFor } from "@/lib/suggest";

/** "Did you mean …" or narrower searches. Streams in after the results, which never wait for it. */
export async function SearchSuggestions({ params, total, hrefFor }: { params: SearchParams; total: number; hrefFor: (q: string) => string }) {
  const [t, s] = await Promise.all([getTranslations("search"), suggestFor(params, total)]);
  const meant = s.didYouMean.length > 0;
  const list = meant ? s.didYouMean : s.narrower;
  if (!list.length) return null;
  return (
    <nav aria-label={meant ? t("didYouMean") : t("narrower")} className={`mb-4 flex flex-wrap items-center gap-2 ${meant ? "text-base" : "text-sm"}`}>
      <span className="text-stone-600">{meant ? t("didYouMean") : t("narrower")}</span>
      {list.map((q) => (
        <Link
          key={q}
          prefetch={false}
          href={hrefFor(q)}
          className={
            meant
              ? "rounded-md px-1 font-semibold text-primary underline underline-offset-4 hover:text-primary-deep"
              : "rounded-full border border-stone-300 bg-white px-3 py-1 text-ink transition hover:border-primary hover:text-primary"
          }
        >
          {q}
        </Link>
      ))}
    </nav>
  );
}
