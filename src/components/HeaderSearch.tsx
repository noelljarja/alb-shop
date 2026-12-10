"use client";
import { useEffect, useState } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * Wrapper around the header's compact search. On the home page it hides while the hero search
 * (`#home-search`) is in view and fades in once that scrolls out; elsewhere it is always shown.
 * Desktop keeps the space (no layout jump), mobile collapses it.
 */
export function HeaderSearch({ children }: { children: React.ReactNode }) {
  // usePathname from next-intl returns the path without the locale prefix: "/" on / and /en.
  const isHome = usePathname() === "/";
  const [heroVisible, setHeroVisible] = useState(isHome);

  useEffect(() => {
    if (!isHome) {
      setHeroVisible(false);
      return;
    }
    const el = document.getElementById("home-search");
    if (!el) {
      setHeroVisible(false);
      return;
    }
    // The sticky header (~64px) covers the top of the viewport. On mobile, showing the search makes
    // the header taller and pushes the page down; a larger margin once shown keeps that shift from
    // flipping the state straight back (hysteresis).
    const io = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), {
      rootMargin: heroVisible ? "-64px 0px 0px 0px" : "-128px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [isHome, heroVisible]);

  const hidden = isHome && heroVisible;
  return (
    <div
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
