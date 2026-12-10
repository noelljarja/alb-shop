"use server";
import { redirect } from "next/navigation";
import { checkUserCredentials, createStatsSession, destroyStatsSession } from "@/lib/auth";

export async function statsLogin(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const email = String(form.get("email") ?? "").trim();
  const id = await checkUserCredentials(email, String(form.get("password") ?? ""));
  if (!id) {
    await new Promise((r) => setTimeout(r, 1000)); // slow down guessing
    return { error: "Wrong email or password" };
  }
  await createStatsSession(id);
  redirect("/stats");
}

export async function statsLogout() {
  await destroyStatsSession();
  redirect("/stats/login");
}
