import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

const NAV = [
  ["/admin", "Dashboard"],
  ["/admin/shops", "Shops"],
  ["/admin/candidates", "Candidates"],
  ["/admin/categories", "Category mapping"],
  ["/admin/categories/tree", "Category tree"],
  ["/admin/gifts", "Gift helper"],
  ["/admin/users", "Stats users"],
  ["/admin/settings", "Settings"],
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="flex min-h-screen">
      <aside className="w-52 shrink-0 border-r border-stone-200 bg-white p-4">
        <Link href="/admin" className="mb-6 block font-bold">Ku ta blej? <span className="font-normal text-stone-400">admin</span></Link>
        <nav className="space-y-1">
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className="block rounded-md px-2 py-1.5 hover:bg-stone-100">{label}</Link>
          ))}
        </nav>
        <div className="mt-8 space-y-2 border-t border-stone-100 pt-4 text-stone-500">
          <a href="/" target="_blank" className="block hover:text-stone-900">View site ↗</a>
          <a href="/stats" className="block hover:text-stone-900">Statistics →</a>
          <form action={logout}>
            <button className="hover:text-stone-900">Sign out ({admin})</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 space-y-4 p-6">{children}</main>
    </div>
  );
}
