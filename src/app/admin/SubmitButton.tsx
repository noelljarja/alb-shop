"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * Submit button for admin forms: disabled with a spinner (and elapsed seconds for slow jobs) while the
 * form's action runs, then a short "Done" so actions that only refresh the page still show they worked.
 * Plain GET forms (filters, Detect) show the spinner until the next page has loaded.
 */
export function SubmitButton({
  children,
  className,
  title,
  pendingLabel = "Working…",
  confirm,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
  pendingLabel?: string;
  /** Ask before submitting. */
  confirm?: string;
}) {
  const { pending: actionPending } = useFormStatus();
  const [navigating, setNavigating] = useState(false);
  const pending = actionPending || navigating;
  const [seconds, setSeconds] = useState(0);
  const [done, setDone] = useState(false);
  const wasPending = useRef(false);

  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      setDone(false);
      setSeconds(0);
      const t = setInterval(() => setSeconds((s) => s + 1), 1000);
      return () => clearInterval(t);
    }
    if (wasPending.current) {
      wasPending.current = false;
      setDone(true);
      const t = setTimeout(() => setDone(false), 2500);
      return () => clearTimeout(t);
    }
  }, [pending]);

  return (
    <button
      type="submit"
      title={title}
      aria-busy={pending}
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault();
          return;
        }
        const form = e.currentTarget.form;
        // Server-action forms report through useFormStatus; plain GET forms navigate the whole page.
        const plain = form && !form.getAttribute("action")?.startsWith("javascript:") && form.method.toLowerCase() === "get";
        if (plain && form.checkValidity()) setTimeout(() => setNavigating(true), 0);
      }}
      className={`${className ?? ""} inline-flex items-center justify-center gap-1.5 disabled:cursor-wait disabled:opacity-70`}
    >
      {pending ? (
        <>
          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
          {pendingLabel}
          {seconds >= 2 && <span className="tabular-nums opacity-70">{seconds} s</span>}
        </>
      ) : done ? (
        <>✓ Done</>
      ) : (
        children
      )}
    </button>
  );
}
