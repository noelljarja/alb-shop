import type { Metadata } from "next";
import { TrackPage } from "@/components/TrackPage";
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
    <div className="page-enter mx-auto max-w-2xl space-y-4 rounded-2xl border border-stone-200 bg-white p-6 text-stone-700">
      <TrackPage kind="other" pageKey="about" />
      <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
      <p>{t("body1")}</p>
      <p>{t("body2")}</p>
      <h2 id="bot" className="pt-2 text-lg font-semibold text-ink">{t("botTitle")}</h2>
      <p>{t("bot")}</p>
      <h2 id="privacy" className="pt-2 text-lg font-semibold text-ink">{t("privacyTitle")}</h2>
      <p>{t("privacy")}</p>
    </div>
  );
}
