import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("about");
  return { title: t("title") };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("about");
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-stone-200 bg-white p-6 text-stone-700">
      <h1 className="text-2xl font-bold text-stone-900">{t("title")}</h1>
      <p>{t("body1")}</p>
      <p>{t("body2")}</p>
      <h2 id="bot" className="pt-2 text-lg font-semibold text-stone-900">{t("botTitle")}</h2>
      <p>{t("bot")}</p>
    </div>
  );
}
