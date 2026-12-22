import { getGiftOverview } from "@/lib/gift-learning";
import { describe, type GiftRequest } from "@/shared/gifts";
import { INTERESTS, OCCASIONS, RECIPIENTS } from "@/shared/gift-words";
import { forgetGiftLearning } from "../../actions";
import { buttonLight, Card, Flash, timeAgo } from "../../ui";
import { SubmitButton } from "../../SubmitButton";

const REASON: Record<string, string> = { price: "price", person: "does not suit the person", products: "wrong products", misread: "misunderstood" };
const tagName = (id: string) => [...RECIPIENTS, ...INTERESTS, ...OCCASIONS].find((t) => t.id === id)?.en ?? id;

export default async function GiftHelperPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { totals, problems, learned } = await getGiftOverview();
  const forget = (kind: "word" | "idea", key: string) => (
    <form action={forgetGiftLearning}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="key" value={key} />
      <SubmitButton className={buttonLight} pendingLabel="…">Remove</SubmitButton>
    </form>
  );
  return (
    <>
      <h1 className="text-xl font-bold">Gift helper</h1>
      <Flash msg={sp.msg} />
      <Card title="Last 30 days">
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          {[["Requests", totals.requests], ["Fell short", totals.short], ["Rated good", totals.good], ["Rated bad", totals.bad]].map(([k, v]) => (
            <div key={k}>
              <dt className="text-stone-500">{k}</dt>
              <dd className="text-2xl font-bold tabular-nums">{Number(v)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-stone-500">
          Once a day Gemini looks at the requests that fell short or were rated bad and proposes new words and gift ideas. Words must come from a real request and
          ideas must find real products. Ratings move an idea a little up or down.
        </p>
      </Card>
      <Card title={`Learned gift ideas (${learned.ideas.length})`}>
        {learned.ideas.length ? (
          <table className="w-full text-left">
            <tbody>
              {[...learned.ideas].reverse().map((i) => (
                <tr key={i.id} className="border-t border-stone-100 align-top">
                  <td className="py-2 pr-3 font-medium">{i.sq}<span className="block font-normal text-stone-500">{i.en}</span></td>
                  <td className="py-2 pr-3 text-stone-600">searches: {i.searches.join(", ")}<span className="block text-stone-500">in {i.categories.join(", ")} · ages {i.ages.join("–")} · {i.at}</span></td>
                  <td className="py-2 text-right">{forget("idea", i.id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-stone-500">None yet.</p>
        )}
      </Card>
      <Card title={`Learned words (${learned.words.length})`}>
        {learned.words.length ? (
          <table className="w-full text-left">
            <tbody>
              {[...learned.words].reverse().slice(0, 200).map((w) => (
                <tr key={w.word} className="border-t border-stone-100">
                  <td className="py-1.5 pr-3 font-medium">{w.word}</td>
                  <td className="py-1.5 pr-3 text-stone-600">{w.kind === "filler" ? "ignored" : `${w.kind}: ${tagName(w.tag)}`} · {w.at}</td>
                  <td className="py-1.5 text-right">{forget("word", w.word)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-stone-500">None yet.</p>
        )}
      </Card>
      <Card title="Requests that did not go well">
        <p className="mb-2 text-stone-500">Without names, numbers or who wrote them; deleted after 30 days.</p>
        <table className="w-full text-left">
          <tbody>
            {problems.map((p) => (
              <tr key={p.id} className="border-t border-stone-100 align-top">
                <td className="py-1.5 pr-3">{p.message}</td>
                <td className="py-1.5 pr-3 text-stone-500">{describe({ interests: [], ...(p.request as Partial<GiftRequest>) }, "en").join(" · ") || "nothing understood"}</td>
                <td className="py-1.5 pr-3">{p.rating === -1 ? `👎 ${REASON[p.reason ?? ""] ?? ""}` : p.rating === 1 ? "👍" : ""}</td>
                <td className="whitespace-nowrap py-1.5 text-right text-stone-500">{p.results} products · {timeAgo(p.createdAt)}{p.reviewedAt ? " · reviewed" : ""}</td>
              </tr>
            ))}
            {!problems.length && (
              <tr>
                <td className="text-stone-500">None.</td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  );
}
