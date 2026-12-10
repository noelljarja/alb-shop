"use server";
import { db, schema } from "@/db";
import { and, eq, gt, sql } from "drizzle-orm";

export interface SuggestState {
  status: "idle" | "ok" | "invalid";
}

export async function suggestShop(_prev: SuggestState, form: FormData): Promise<SuggestState> {
  // Honeypot: bots fill every field.
  if (form.get("website")) return { status: "ok" };
  let url = String(form.get("url") ?? "").trim();
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  try {
    const u = new URL(url);
    if (!u.hostname.includes(".")) throw new Error("bad host");
    url = u.origin;
  } catch {
    return { status: "invalid" };
  }
  // Ignore duplicates submitted in the last day.
  const recent = await db
    .select({ id: schema.shopSuggestions.id })
    .from(schema.shopSuggestions)
    .where(and(eq(schema.shopSuggestions.url, url), gt(schema.shopSuggestions.createdAt, sql`NOW() - INTERVAL 1 DAY`)));
  if (!recent.length) {
    await db.insert(schema.shopSuggestions).values({
      url,
      name: String(form.get("name") ?? "").slice(0, 200) || null,
      note: String(form.get("note") ?? "").slice(0, 1000) || null,
    });
  }
  return { status: "ok" };
}
