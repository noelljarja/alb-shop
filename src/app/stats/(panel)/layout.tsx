import Link from "next/link";
import { requireStatsViewer } from "@/lib/auth";
import { statsLogout } from "../actions";

export const dynamic = "force-dynamic";

const NAV = [
  ["/stats", "Overview"],
  ["/stats/categories", "Categories"],
  ["/stats/searches", "Searches"],
  ["/stats/shops", "Shops & products"],
];

export default async function StatsPanelLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireStatsViewer();
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/stats" className="font-bold">Ku ta blej? <span className="font-normal text-stone-400">statistics</span></Link>
          <nav className="flex flex-wrap gap-1">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="rounded-md px-2.5 py-1.5 text-stone-600 hover:bg-canvas hover:text-ink">{label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-stone-500">
            {viewer.isAdmin && <Link href="/admin" className="hover:text-ink">Admin →</Link>}
            <span>{viewer.name}</span>
            {!viewer.isAdmin && (
              <form action={statsLogout}>
                <button className="hover:text-ink">Sign out</button>
              </form>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">{children}</main>
    </div>
  );
}
