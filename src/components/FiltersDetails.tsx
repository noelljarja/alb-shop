"use client";
import { useEffect, useRef } from "react";

const DESKTOP = "(min-width: 1024px)"; // Tailwind `lg`

/**
 * The search filter panel as a <details>: closed by default on small screens, always open from `lg` up.
 * Server-rendered closed (mobile first); opened on mount when the screen is wide.
 * A new `resetKey` (other filters) closes it again on small screens, so that the results are in view.
 */
export function FiltersDetails({ summary, resetKey, children }: { summary: React.ReactNode; resetKey?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const sync = () => {
      if (ref.current) ref.current.open = mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [resetKey]);

  return (
    <details ref={ref} className="group rounded-xl border border-stone-200 bg-white text-sm">
      <summary
        // On desktop the panel cannot be closed: the summary acts as a plain heading.
        onClick={(e) => {
          if (window.matchMedia(DESKTOP).matches) e.preventDefault();
        }}
        className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-stone-800 lg:cursor-default [&::-webkit-details-marker]:hidden"
      >
        {summary}
        <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 text-stone-500 transition group-open:rotate-180 lg:hidden">
          <path d="M5 7l5 6 5-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="border-t border-stone-100 p-4 pt-3 lg:border-t-0 lg:pt-0">{children}</div>
    </details>
  );
}
