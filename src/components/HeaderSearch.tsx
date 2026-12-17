"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * Wrapper around the header's compact search. On the home page it hides while the hero search
 * (`#home-search`) is in view and fades in once that scrolls out; elsewhere it is always shown.
 * Desktop keeps the space (no layout jump), mobile collapses it.
 */
export function HeaderSearch({ children }: { children: React.ReactNode }) {
  // usePathname from next-intl returns the path without the locale prefix: "/" on / and /en.
  const pathname = usePathname();
  const isHome = pathname === "/";
  const ref = useRef<HTMLDivElement>(null);
  const [heroVisible, setHeroVisible] = useState(isHome);

  useEffect(() => {
    if (!isHome) {
      setHeroVisible(false);
      return;
    }
    let io: IntersectionObserver | undefined;
    const watch = () => {
      const el = document.getElementById("home-search");
      // While the page streams in, React keeps finished parts in a hidden element first.
      if (!el || el.closest("[hidden]")) return false;
      // The sticky header (~64px) covers the top of the viewport. On mobile, showing the search makes
      // the header taller and pushes the page down; a larger margin once shown keeps that shift from
      // flipping the state straight back (hysteresis).
      io = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), {
        rootMargin: heroVisible ? "-64px 0px 0px 0px" : "-128px 0px 0px 0px",
      });
      io.observe(el);
      return true;
    };
    if (watch()) return () => io?.disconnect();
    // The skeleton is still shown (loading.tsx): stay hidden and wait for the real search box.
    setHeroVisible(true);
    const mo = new MutationObserver(() => {
      if (watch()) mo.disconnect();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io?.disconnect();
    };
  }, [isHome, heroVisible]);

  // The header stays between pages: do not keep an old search text once the visitor leaves the results.
  useEffect(() => {
    if (pathname !== "/search") ref.current?.querySelector("form")?.reset();
  }, [pathname]);

  const hidden = isHome && heroVisible;
  return (
    <div
      ref={ref}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      className={`order-3 w-full transition-opacity duration-300 md:order-none md:flex-1 ${
        hidden ? "hidden opacity-0 md:invisible md:block" : "opacity-100"
      }`}
    >
      {children}
    </div>
  );
}
