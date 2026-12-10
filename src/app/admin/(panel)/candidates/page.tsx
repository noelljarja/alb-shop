import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { addCandidateManually, approveCandidate, rejectCandidate, runDiscoveryNow } from "../../actions";
import { Badge, button, buttonLight, Card, Flash, input, timeAgo } from "../../ui";
import { SubmitButton } from "@/app/admin/SubmitButton";

const STATUSES = ["pending", "approved", "rejected"] as const;

export default async function Candidates({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as (typeof STATUSES)[number]) ? (sp.status as (typeof STATUSES)[number]) : "pending";
  const [rows, counts, suggestions] = await Promise.all([
    db.select().from(schema.shopCandidates).where(eq(schema.shopCandidates.status, status)).orderBy(desc(schema.shopCandidates.score), desc(schema.shopCandidates.createdAt)).limit(200),
    db.select({ status: schema.shopCandidates.status, n: sql<number>`COUNT(*)` }).from(schema.shopCandidates).groupBy(schema.shopCandidates.status),
    db.select().from(schema.shopSuggestions).where(eq(schema.shopSuggestions.processed, false)).orderBy(desc(schema.shopSuggestions.createdAt)).limit(50),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.status, Number(c.n)]));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Shop candidates</h1>
        <div className="flex gap-2">
          <form action={addCandidateManually} className="flex gap-2">
            <input name="url" placeholder="https://new-shop.al" required className={`${input} w-64`} />
            <SubmitButton className={buttonLight}>Add manually</SubmitButton>
          </form>
          <form action={runDiscoveryNow}>
            <SubmitButton className={button}>Run discovery now</SubmitButton>
          </form>
        </div>
      </div>
      <Flash msg={sp.msg} />
      <p className="text-stone-500">
        The daily discovery job finds sites, checks for Albanian text, a real shop and delivery to Albania, then queues them here with a score. Approving one adds it as a shop and syncs it on the next run.
      </p>
      <nav className="flex gap-2">
        {STATUSES.map((s) => (
          <a key={s} href={`?status=${s}`} className={`rounded-full border px-3 py-1 ${s === status ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white"}`}>
            {s} ({count[s] ?? 0})
          </a>
        ))}
      </nav>

      {suggestions.length > 0 && (
        <Card title={`Waiting for verification: ${suggestions.length} public suggestion(s)`}>
          <p className="mb-2 text-stone-500">These come from the “Suggest a shop” form; the next discovery run verifies and scores them.</p>
          <ul className="space-y-1">
            {suggestions.map((s) => (
              <li key={s.id}>
                <a href={s.url} target="_blank" className="underline">{s.url}</a> {s.name && `· ${s.name}`} {s.note && <span className="text-stone-500">· {s.note}</span>} <span className="text-stone-400">· {timeAgo(s.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-left">
          <thead className="bg-stone-50 text-xs uppercase text-stone-500">
            <tr>
              <th className="px-3 py-2">Site</th>
              <th className="px-3">Score</th>
              <th className="px-3">Platform</th>
              <th className="px-3">Albanian</th>
              <th className="px-3">Signals</th>
              <th className="px-3">Found via</th>
              <th className="px-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t border-stone-100 align-top">
                <td className="px-3 py-2">
                  <a href={c.url} target="_blank" className="font-medium hover:underline">{c.name || c.domain} ↗</a>
                  <div className="text-xs text-stone-500">{c.domain} · {c.country ?? "?"} · {timeAgo(c.createdAt)}</div>
                </td>
                <td className="px-3 py-2 font-semibold">{c.score}</td>
                <td className="px-3 py-2">{c.detectedPlatform ?? "–"}</td>
                <td className="px-3 py-2">{c.languageScore ?? "–"}</td>
                <td className="max-w-xs px-3 py-2 text-xs text-stone-600">{Array.isArray(c.signals?.reasons) ? (c.signals!.reasons as string[]).join(", ") : ""}</td>
                <td className="px-3 py-2 text-xs">{c.foundVia}</td>
                <td className="px-3 py-2">
                  {c.status === "pending" ? (
                    <div className="flex gap-2">
                      <form action={approveCandidate.bind(null, c.id)}>
                        <SubmitButton className="rounded-md bg-green-700 px-2.5 py-1 text-white hover:bg-green-800" pendingLabel="Adding shop…">Approve</SubmitButton>
                      </form>
                      <form action={rejectCandidate.bind(null, c.id)}>
                        <SubmitButton className={buttonLight}>Reject</SubmitButton>
                      </form>
                    </div>
                  ) : c.status === "rejected" ? (
                    <div className="flex flex-col items-start gap-1">
                      <Badge>{c.notes ? "auto-rejected" : "rejected"}</Badge>
                      {c.notes && <span className="text-xs text-stone-500">{c.notes}</span>}
                      <form action={approveCandidate.bind(null, c.id)}>
                        <SubmitButton className={buttonLight} pendingLabel="Adding shop…">Approve anyway</SubmitButton>
                      </form>
                    </div>
                  ) : (
                    <Badge>{c.status}</Badge>
                  )}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-stone-500">Nothing here.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
