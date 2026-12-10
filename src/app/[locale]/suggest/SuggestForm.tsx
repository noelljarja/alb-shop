"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { suggestShop, type SuggestState } from "./actions";

export function SuggestForm() {
  const t = useTranslations("suggest");
  const [state, action, pending] = useActionState<SuggestState, FormData>(suggestShop, { status: "idle" });
  if (state.status === "ok") return <p className="rounded-xl bg-green-50 p-4 text-green-800">{t("thanks")}</p>;
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{t("url")}</span>
        <input name="url" required placeholder="https://" className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      </label>
      {state.status === "invalid" && <p className="text-sm text-red-700">{t("invalid")}</p>}
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{t("name")}</span>
        <input name="name" className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{t("note")}</span>
        <textarea name="note" rows={3} className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      </label>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <button disabled={pending} className="rounded-lg bg-primary px-4 py-2 font-medium text-white hover:bg-primary-deep disabled:opacity-60">
        {t("submit")}
      </button>
    </form>
  );
}
