import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCategoryBySlug } from "@/lib/queries";
import { catName } from "@/lib/format";
import { SearchView } from "@/components/SearchView";
import { CategoryIcon } from "@/components/CategoryIcon";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const cat = await getCategoryBySlug(slug);
  return cat ? { title: catName(cat, locale), alternates: { languages: { sq: `/category/${slug}`, en: `/en/category/${slug}` } } } : {};
}

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const cat = await getCategoryBySlug(slug);
  if (!cat) notFound();
  const t = await getTranslations("category");
  return (
    <div className="page-enter space-y-5">
      <div>
        {cat.parent && (
          <Link href={`/category/${cat.parent.slug}`} className="text-sm text-stone-500 hover:text-secondary-deep">← {catName(cat.parent, locale)}</Link>
        )}
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-canvas text-primary">
            <CategoryIcon slug={cat.parent?.slug ?? cat.slug} className="h-6 w-6" />
          </span>
          {catName(cat, locale)}
        </h1>
      </div>
      {cat.children.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {cat.children.map((c) => (
            <Link key={c.id} href={`/category/${c.slug}`} className="rounded-full border border-stone-300 bg-white px-3 py-1 text-sm hover:border-secondary hover:text-secondary-deep">
              {catName(c, locale)}
            </Link>
          ))}
          <span className="sr-only">{t("subcategories")}</span>
        </div>
      )}
      <SearchView raw={await searchParams} path={`/category/${slug}`} fixed={{ category: slug }} />
    </div>
  );
}
