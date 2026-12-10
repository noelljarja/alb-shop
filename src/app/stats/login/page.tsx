import { redirect } from "next/navigation";
import { getStatsViewer } from "@/lib/auth";
import { StatsLoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function StatsLoginPage() {
  if (await getStatsViewer()) redirect("/stats");
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-lg font-bold">Ku ta blej? · Statistics</h1>
        <p className="mb-5 text-stone-500">Sign in with the account you were given.</p>
        <StatsLoginForm />
      </div>
    </div>
  );
}
