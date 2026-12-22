"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useTranslations } from "next-intl";

// The chat itself loads only when someone opens it.
const GiftChat = dynamic(() => import("./GiftChat").then((m) => m.GiftChat), { ssr: false });

/** The button in the corner that opens the gift helper. The chat keeps its messages while closed. */
export function GiftHelper() {
  const t = useTranslations("gift");
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setUsed(true);
          }}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
        >
          <span aria-hidden className="text-lg leading-none">🎁</span>
          {t("open")}
        </button>
      )}
      {used && <GiftChat open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
