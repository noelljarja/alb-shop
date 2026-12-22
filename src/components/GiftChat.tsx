"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { RotateCcw, SendHorizontal, ThumbsDown, ThumbsUp, X } from "lucide-react";
import type { GiftAnswer } from "@/lib/gifts";
import { ProductCard } from "./ProductCard";

type Entry = { key: number; from: "me"; text: string } | { key: number; from: "helper"; answer: GiftAnswer; message: string } | { key: number; from: "error"; busy: boolean };

const REASONS = ["price", "person", "products", "misread"] as const;
const chip = "rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm text-ink transition hover:border-primary hover:text-primary disabled:opacity-50";

/** The gift helper's chat (see src/shared/gifts.ts for how it understands). */
export function GiftChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("gift");
  const locale = useLocale();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState(false);
  const nextKey = useRef(1);
  /** Goes up at "start over", so that an answer still on its way is dropped. */
  const round = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // On phones the keyboard would cover the greeting.
    if (window.matchMedia("(min-width: 640px)").matches) input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Show a new answer from its beginning: it is often taller than the window.
  useEffect(() => {
    const box = log.current;
    const last = box?.querySelector<HTMLElement>("[data-entry]:last-of-type");
    if (!box || !last) return;
    const mine = box.querySelectorAll<HTMLElement>("[data-mine]");
    const target = mine[mine.length - 1] ?? last;
    box.scrollTo({ top: target.offsetTop - 12, behavior: "smooth" });
  }, [entries, waiting]);

  const answers = entries.filter((e) => e.from === "helper").map((e) => e.answer);
  const last = answers[answers.length - 1];

  async function send(message: string) {
    const msg = message.trim().slice(0, 300);
    if (!msg || waiting) return;
    const thisRound = round.current;
    setText("");
    setWaiting(true);
    setEntries((l) => [...l, { key: nextKey.current++, from: "me", text: msg }]);
    let entry: Entry;
    try {
      const res = await fetch("/api/gift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          locale: locale === "en" ? "en" : "sq",
          state: last?.state,
          shownIdeas: [...new Set(answers.flatMap((a) => a.groups.map((g) => g.idea)))].slice(-200),
          shownProducts: answers.flatMap((a) => a.groups.flatMap((g) => g.items.map((p) => p.id))).slice(-300),
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) entry = { key: nextKey.current++, from: "error", busy: res.status === 429 };
      else entry = { key: nextKey.current++, from: "helper", answer: (await res.json()) as GiftAnswer, message: msg };
    } catch {
      entry = { key: nextKey.current++, from: "error", busy: false };
    }
    if (thisRound !== round.current) return;
    setWaiting(false);
    setEntries((l) => [...l, entry]);
  }

  return (
    <section
      role="dialog"
      aria-label={t("title")}
      hidden={!open}
      className="fixed inset-0 z-40 flex flex-col bg-canvas sm:inset-auto sm:bottom-4 sm:right-4 sm:h-[min(44rem,calc(100dvh-2rem))] sm:w-[26rem] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-stone-200 sm:shadow-2xl [&[hidden]]:hidden"
    >
      <header className="flex items-center gap-2 border-b border-stone-200 bg-white px-4 py-3">
        <span aria-hidden className="text-xl leading-none">🎁</span>
        <h2 className="flex-1 font-semibold">{t("title")}</h2>
        {entries.length > 0 && (
          <button
            type="button"
            title={t("restart")}
            aria-label={t("restart")}
            onClick={() => {
              round.current++;
              setWaiting(false);
              setEntries([]);
            }}
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-ink"
          >
            <RotateCcw size={18} aria-hidden />
          </button>
        )}
        <button type="button" title={t("close")} aria-label={t("close")} onClick={onClose} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-ink">
          <X size={20} aria-hidden />
        </button>
      </header>

      <div ref={log} role="log" aria-live="polite" className="relative flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
        <Bubble>{t("hello")}</Bubble>
        {entries.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {["Mamin", "Babin", "Të dashurën", "Të dashurin", "Fëmijë", "Bebe", "Koleg"].map((sq, i) => {
              const label = locale === "en" ? ["Mum", "Dad", "Girlfriend", "Boyfriend", "A child", "A baby", "A colleague"][i] : sq;
              return (
                <button key={sq} type="button" className={chip} disabled={waiting} onClick={() => send(label)}>
                  {label}
                </button>
              );
            })}
          </div>
        )}
        {entries.map((e, i) =>
          e.from === "me" ? (
            <div key={e.key} data-entry data-mine className="ml-auto w-fit max-w-[85%] break-words rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-white">
              {e.text}
            </div>
          ) : e.from === "error" ? (
            <div key={e.key} data-entry>
              <Bubble>{e.busy ? t("busy") : t("error")}</Bubble>
            </div>
          ) : (
            <Answer key={e.key} answer={e.answer} message={e.message} current={i === entries.length - 1 && !waiting} send={send} />
          ),
        )}
        {waiting && (
          <Bubble>
            <span className="animate-pulse text-stone-500">{t("thinking")}</span>
          </Bubble>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
        className="border-t border-stone-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex gap-2">
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={300}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            autoComplete="off"
            // 16px: a smaller size makes iPhones zoom in on the field.
            className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 text-base outline-none focus:border-primary"
          />
          <button type="submit" disabled={waiting || !text.trim()} aria-label={t("send")} className="rounded-xl bg-primary px-3.5 text-white hover:bg-primary-deep disabled:opacity-40">
            <SendHorizontal size={20} aria-hidden />
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-stone-500">{t("privacy")}</p>
      </form>
    </section>
  );
}

function Bubble({ children }: { children: React.ReactNode }) {
  return <div className="w-fit max-w-[92%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-sm text-ink shadow-sm">{children}</div>;
}

function Answer({ answer: a, message, current, send }: { answer: GiftAnswer; message: string; current: boolean; send: (text: string) => void }) {
  const t = useTranslations("gift");
  return (
    <div data-entry className="space-y-3">
      {a.understood.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {a.understood.map((u) => (
            <li key={u} className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary-deep">
              {u}
            </li>
          ))}
        </ul>
      )}
      <Bubble>
        {a.outcome === "found" ? t("found") : a.outcome === "none" ? t("none") : t("nothing")}
        {a.unknown.length > 0 && !a.groups.some((g) => g.idea === "search") && (
          <span className="mt-1 block text-stone-500">{t("unknown", { words: a.unknown.slice(0, 5).join(", ") })}</span>
        )}
      </Bubble>
      {a.groups.map((g) => (
        <div key={g.idea}>
          <h3 className="mb-1.5 text-sm font-semibold">{g.idea === "search" ? t("searchLabel", { q: g.label }) : g.label}</h3>
          <div className="grid grid-cols-2 gap-2">
            {g.items.map((p) => (
              <ProductCard key={p.id} p={p} from={{ src: "other" }} />
            ))}
          </div>
        </div>
      ))}
      {a.outcome !== "nothing" && <Rating id={a.id} message={message} />}
      {current && a.question && (
        <div className="space-y-2">
          <Bubble>{t(`ask.${a.question.id}`)}</Bubble>
          <div className="flex flex-wrap gap-2">
            {a.question.options.map((o) => (
              <button key={o.text} type="button" className={chip} onClick={() => send(o.text)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {current && a.outcome === "found" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${chip} font-medium`} onClick={() => send(t("more"))}>
            {t("more")}
          </button>
          <button type="button" className={`${chip} font-medium`} onClick={() => send(t("cheaper"))}>
            {t("cheaper")}
          </button>
        </div>
      )}
    </div>
  );
}

/** 👍 / 👎, and for 👎 what was wrong. A bad rating counts at once; the reason is optional. */
function Rating({ id, message }: { id: string; message: string }) {
  const t = useTranslations("gift");
  const [step, setStep] = useState<"ask" | "why" | "done">("ask");
  const rate = (rating: 1 | -1, reason?: string) =>
    void fetch("/api/gift/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, rating, reason, message: rating === -1 ? message : undefined }),
      keepalive: true,
    }).catch(() => {});
  if (step === "done") return <p className="text-xs text-stone-500">{t("thanks")}</p>;
  if (step === "why")
    return (
      <div className="space-y-1.5">
        <p className="text-xs text-stone-600">{t("why")}</p>
        <div className="flex flex-wrap gap-1.5">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              className="rounded-full border border-stone-300 bg-white px-2.5 py-1 text-xs hover:border-secondary"
              onClick={() => {
                rate(-1, r);
                setStep("done");
              }}
            >
              {t(`reasons.${r}`)}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className="flex items-center gap-1 text-xs text-stone-500">
      <span className="mr-1">{t("rate")}</span>
      <button
        type="button"
        aria-label={t("good")}
        title={t("good")}
        className="rounded-lg p-2 hover:bg-white hover:text-primary"
        onClick={() => {
          rate(1);
          setStep("done");
        }}
      >
        <ThumbsUp size={16} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={t("bad")}
        title={t("bad")}
        className="rounded-lg p-2 hover:bg-white hover:text-secondary-deep"
        onClick={() => {
          rate(-1);
          setStep("why");
        }}
      >
        <ThumbsDown size={16} aria-hidden />
      </button>
    </div>
  );
}
