import type { Metadata } from "next";
import { TrackPage } from "@/components/TrackPage";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SuggestForm } from "./SuggestForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("suggest");
  return { title: t("title") };
}

export default async function SuggestPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("suggest");
  return (
    <div className="page-enter mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-6">
      <TrackPage kind="other" pageKey="suggest" />
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 text-stone-600">{t("intro")}</p>
      <p className="mb-5 mt-2 text-sm text-stone-500">{t("criteria")}</p>
      <SuggestForm />
    </div>
  );
}
