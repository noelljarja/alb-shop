"use client";
import { useState } from "react";

/** Shop logo (hotlinked favicon/icon) with a letter fallback when missing or broken. */
export function ShopLogo({ src, name, size = 32 }: { src: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const letter = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-stone-100 font-semibold text-stone-500"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      {letter}
      {src && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full bg-white object-contain"
        />
      )}
    </span>
  );
}

export function CountryBadge({ country, label }: { country: string; label?: string }) {
  return (
    <span title={label} className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-stone-600">
      {country === "OT" ? (label ?? country) : country}
    </span>
  );
}
