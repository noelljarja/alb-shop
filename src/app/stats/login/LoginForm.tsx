"use client";
import { useActionState } from "react";
import { statsLogin } from "../actions";

export function StatsLoginForm() {
  const [state, action, pending] = useActionState(statsLogin, {});
  return (
    <form action={action} className="space-y-3">
      <input name="email" type="email" autoComplete="username" placeholder="Email" required className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      <input name="password" type="password" autoComplete="current-password" placeholder="Password" required className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      {state.error && <p className="text-red-700">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-lg bg-primary py-2 font-medium text-white hover:bg-primary-deep disabled:opacity-60">
        Sign in
      </button>
    </form>
  );
}
