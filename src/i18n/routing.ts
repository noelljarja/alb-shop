import { defineRouting } from "next-intl/routing";

/** Albanian is the default (no URL prefix); English lives under /en. Paths are English for both. */
export const routing = defineRouting({
  locales: ["sq", "en"],
  defaultLocale: "sq",
  localePrefix: "as-needed",
  localeDetection: false,
});

export type Locale = (typeof routing.locales)[number];
