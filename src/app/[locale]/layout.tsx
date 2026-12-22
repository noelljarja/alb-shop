import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { Footer, Header } from "@/components/Header";
import { Analytics } from "@/components/Analytics";
import { GiftHelper } from "@/components/GiftHelper";
import { NavigationProgress } from "@/components/NavigationProgress";
import "../globals.css";

const SITE = process.env.SITE_URL ?? "http://localhost:3000";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "site" });
  return {
    metadataBase: new URL(SITE),
    title: { default: `${t("name")} · ${t("tagline")}`, template: `%s · ${t("name")}` },
    description: t("description"),
    alternates: { languages: { sq: "/", en: "/en" } },
    openGraph: { siteName: t("name"), locale: locale === "en" ? "en_GB" : "sq_AL", type: "website" },
  };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html lang={locale}>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <NextIntlClientProvider>
          <Suspense>
            <NavigationProgress />
          </Suspense>
          <Suspense>
            <Header />
          </Suspense>
          <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
          <Footer />
          <GiftHelper />
          <Suspense>
            <Analytics />
          </Suspense>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
