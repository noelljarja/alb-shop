"use client";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

const KEY = "ktb-consent"; // "granted" | "denied"
const REOPEN_EVENT = "ktb-consent-open";

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

/** Footer link that shows the cookie banner again. */
export function ConsentLink() {
  const t = useTranslations("consent");
  if (!process.env.NEXT_PUBLIC_GA_ID) return null;
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(REOPEN_EVENT))} className="hover:text-secondary-deep">
      {t("link")}
    </button>
  );
}

/**
 * Google Analytics 4, loaded only after the visitor accepts cookies (nothing is sent to Google before).
 * Does nothing when NEXT_PUBLIC_GA_ID is not set. The site's own visit counts are cookieless and separate.
 */
export function Analytics() {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  const t = useTranslations("consent");
  const [consent, setConsent] = useState<"granted" | "denied" | null | undefined>(undefined); // undefined = not read yet
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    const stored = localStorage.getItem(KEY);
    setConsent(stored === "granted" || stored === "denied" ? stored : null);
    const reopen = () => setConsent(null);
    window.addEventListener(REOPEN_EVENT, reopen);
    return () => window.removeEventListener(REOPEN_EVENT, reopen);
  }, []);

  // App Router navigations do not reload the page: send a page_view for each one.
  useEffect(() => {
    if (consent === "granted" && window.gtag) window.gtag("event", "page_view", { page_location: window.location.href, page_title: document.title });
  }, [consent, pathname, search]);

  if (!gaId) return null;

  const choose = (value: "granted" | "denied") => {
    localStorage.setItem(KEY, value);
    window.gtag?.("consent", "update", { analytics_storage: value });
    setConsent(value);
  };

  return (
    <>
      {consent === "granted" && (
        <>
          <Script id="ga-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
gtag('js',new Date());gtag('config',${JSON.stringify(gaId)},{anonymize_ip:true});`}
          </Script>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`} strategy="afterInteractive" />
        </>
      )}
      {consent === null && (
        <div role="dialog" aria-live="polite" aria-label={t("title")} className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-4 shadow-lg sm:inset-x-auto sm:right-4">
          <p className="font-semibold text-ink">{t("title")}</p>
          <p className="mt-1 text-sm text-stone-600">{t("body")}</p>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => choose("denied")} className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium hover:border-stone-500">
              {t("reject")}
            </button>
            <button type="button" onClick={() => choose("granted")} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-deep">
              {t("accept")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
