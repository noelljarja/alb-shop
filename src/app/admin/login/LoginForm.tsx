"use client";
import { useActionState } from "react";
import { login } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="space-y-3">
      <input name="user" autoComplete="username" placeholder="Username" required className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      <input name="password" type="password" autoComplete="current-password" placeholder="Password" required className="w-full rounded-lg border border-stone-300 px-3 py-2" />
      {state.error && <p className="text-red-700">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-lg bg-stone-900 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-60">
        Sign in
      </button>
    </form>
  );
}
