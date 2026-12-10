import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCategoryBySlug } from "@/lib/queries";
import { catName } from "@/lib/format";
import { SearchView } from "@/components/SearchView";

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
    <div className="space-y-5">
      <div>
        {cat.parent && (
          <Link href={`/category/${cat.parent.slug}`} className="text-sm text-stone-500 hover:text-red-700">← {catName(cat.parent, locale)}</Link>
        )}
        <h1 className="text-2xl font-bold">{cat.icon} {catName(cat, locale)}</h1>
      </div>
      {cat.children.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {cat.children.map((c) => (
            <Link key={c.id} href={`/category/${c.slug}`} className="rounded-full border border-stone-300 bg-white px-3 py-1 text-sm hover:border-red-400 hover:text-red-700">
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
