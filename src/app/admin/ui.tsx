import type { ScrapedProduct } from "@/shared/types";

export function Card({ title, children, actions }: { title?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white">
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-stone-100 px-4 py-3">
          <h2 className="font-semibold">{title}</h2>
          {actions}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

const BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  success: "bg-green-100 text-green-800",
  approved: "bg-green-100 text-green-800",
  paused: "bg-stone-200 text-stone-700",
  partial: "bg-amber-100 text-amber-800",
  pending: "bg-amber-100 text-amber-800",
  running: "bg-blue-100 text-blue-800",
  error: "bg-red-100 text-red-800",
  rejected: "bg-red-100 text-red-800",
};

export function Badge({ children }: { children: string }) {
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${BADGE[children] ?? "bg-stone-100 text-stone-700"}`}>{children}</span>;
}

const MESSAGES: Record<string, string> = {
  created: "Shop created. Run a test preview, then it will sync on the next worker run.",
  saved: "Saved.",
  active: "Shop activated; it will sync on the next worker run.",
  paused: "Shop paused.",
  dispatched: "Sync workflow started on GitHub Actions.",
  queued: "Shop marked as due; it will sync on the next scheduled worker run (GitHub dispatch not configured).",
  approved: "Candidate approved and added as a shop.",
  deleted: "Shop and its products deleted.",
  confirm: "Type DELETE to confirm deletion.",
  "discovery-started": "Discovery workflow started on GitHub Actions.",
  "github-not-configured": "GitHub is not configured; discovery runs on its daily schedule.",
};

/** Messages that report a problem (shown in red); everything else is a success (green). */
const PROBLEMS = /^(confirm|invalid|password-needs|email-already|github-not-configured|error)/;

function messageText(msg: string): string {
  const remap = /^remapped-(\d+)-(\d+)$/.exec(msg);
  if (remap) return `Done: ${remap[1]} shop categories got a new mapping and ${remap[2]} products changed category.`;
  const text = MESSAGES[msg] ?? msg.replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function Flash({ msg }: { msg?: string }) {
  if (!msg) return null;
  const problem = PROBLEMS.test(msg);
  return (
    <div
      role={problem ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-lg border px-4 py-2 ${problem ? "border-red-200 bg-red-50 text-red-900" : "border-green-200 bg-green-50 text-green-900"}`}
    >
      <span aria-hidden>{problem ? "⚠" : "✓"}</span>
      <span>{messageText(msg)}</span>
    </div>
  );
}

export function PreviewTable({ products }: { products: ScrapedProduct[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead className="text-xs uppercase text-stone-500">
          <tr>
            <th className="py-1 pr-2"></th>
            <th className="py-1 pr-2">Name</th>
            <th className="py-1 pr-2">Price</th>
            <th className="py-1 pr-2">Category</th>
            <th className="py-1">Stock</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.externalId} className="border-t border-stone-100 align-top">
              <td className="py-1.5 pr-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.imageUrl && <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded object-contain" />}
              </td>
              <td className="py-1.5 pr-2">
                <a href={p.url} target="_blank" rel="noopener" className="hover:underline">{p.name}</a>
              </td>
              <td className="whitespace-nowrap py-1.5 pr-2">
                {p.salePrice != null ? (
                  <>
                    {p.salePrice} <span className="text-stone-400 line-through">{p.price}</span>
                  </>
                ) : (
                  p.price ?? "–"
                )}{" "}
                {p.currency}
              </td>
              <td className="py-1.5 pr-2 text-stone-500">{p.category?.path ?? p.category?.name ?? "–"}</td>
              <td className="py-1.5">{p.inStock === false ? "out" : "in"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function timeAgo(d: Date | null | undefined): string {
  if (!d) return "–";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  const abs = Math.abs(s);
  const unit = abs < 3600 ? [Math.round(abs / 60), "min"] : abs < 86400 ? [Math.round(abs / 3600), "h"] : [Math.round(abs / 86400), "d"];
  return s >= 0 ? `${unit[0]} ${unit[1]} ago` : `in ${unit[0]} ${unit[1]}`;
}

export const input = "w-full rounded-md border border-stone-300 px-2.5 py-1.5";
export const button = "rounded-md bg-stone-900 px-3 py-1.5 font-medium text-white hover:bg-stone-700";
export const buttonLight = "rounded-md border border-stone-300 bg-white px-3 py-1.5 font-medium hover:border-stone-500";
