import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PhotoSearch } from "@/components/PhotoSearch";
import { TrackPage } from "@/components/TrackPage";
import { catName } from "@/lib/format";
import { photoCategories } from "@/lib/image-search";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("photo");
  return { title: t("title"), robots: { index: false } };
}

/** Trial: finds products of the categories in src/shared/image-search.ts by a photo. */
export default async function PhotoPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("photo");
  const cats = await photoCategories();
  return (
    <div className="page-enter space-y-5">
      <TrackPage kind="other" pageKey="photo" />
      <div>
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold">
          {t("title")}
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-white">{t("testing")}</span>
        </h1>
        <p className="mt-1 text-stone-600">
          {t("trial")}{" "}
          {cats.map((c, i) => (
            <span key={c.slug}>
              {i > 0 && ", "}
              <Link href={`/category/${c.slug}`} className="font-medium text-secondary-deep hover:underline">{catName(c, locale)}</Link>
            </span>
          ))}
        </p>
      </div>
      <PhotoSearch />
    </div>
  );
}
