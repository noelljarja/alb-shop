"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";

/** Give up after this long, e.g. when a navigation was cancelled. */
const MAX_MS = 20_000;

/**
 * Instant feedback for every navigation, from the click until the new page (or its loading.tsx skeleton) is
 * shown: the pressed link or button gets `data-pending`, a bar runs along the top and a "Loading" label appears. When only the query changes (filters, sorting, paging) no skeleton appears,
 * so `data-navigating="same"` on <html> also dims the old results (see `data-results` in globals.css).
 */
export function NavigationProgress() {
  const t = useTranslations("home");
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [active, setActive] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pressed: HTMLElement | null = null;
    const stop = () => {
      clearTimeout(timer);
      pressed?.removeAttribute("data-pending");
      pressed = null;
      delete document.documentElement.dataset.navigating;
      setActive(false);
    };
    const start = (target: URL, el: HTMLElement | null) => {
      if (target.origin !== location.origin) return;
      const samePath = target.pathname === location.pathname;
      if (samePath && target.search === location.search) return;
      clearTimeout(timer);
      pressed?.removeAttribute("data-pending");
      pressed = el;
      pressed?.setAttribute("data-pending", "");
      timer = setTimeout(stop, MAX_MS);
      document.documentElement.dataset.navigating = samePath ? "same" : "other";
      setActive(true);
    };
    const onClick = (e: MouseEvent) => {
      // Modified clicks open a new tab or window; this page stays.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      start(new URL(a.href, location.href), a);
    };
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (form.method !== "get" || (form.target && form.target !== "_self")) return;
      const url = new URL(form.action, location.href);
      url.search = new URLSearchParams([...new FormData(form)].map(([k, v]) => [k, String(v)])).toString();
      // No submitter: a <select> that submits its form when changed (AutoSubmit.tsx).
      const active = document.activeElement;
      start(url, e.submitter ?? (active instanceof HTMLSelectElement && form.contains(active) ? active : null));
    };
    // Capture phase: before next/link handles the click.
    window.addEventListener("click", onClick, true);
    window.addEventListener("submit", onSubmit, true);
    window.addEventListener("pageshow", stop); // back to a page the browser kept in memory
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("pageshow", stop);
      // A new page starts at its top. Next.js leaves small scroll offsets, which the sticky header would cover.
      if (document.documentElement.dataset.navigating === "other" && !location.hash) window.scrollTo(0, 0);
      stop();
    };
    // The address changed: the navigation is done, so the cleanup above ends the progress.
  }, [pathname, search]);

  return (
    <div role="status" className="pointer-events-none fixed inset-0 z-50">
      {active && (
        <>
          <div aria-hidden className="nav-progress h-1 bg-secondary" />
          <div className="nav-label absolute inset-x-0 top-1/2 flex justify-center">
            <span className="flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink shadow-lg ring-1 ring-stone-200">
              <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              {t("loading")}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
