import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-lg font-bold">Dyqane Shqip · Admin</h1>
        <p className="mb-5 text-stone-500">Sign in to manage shops.</p>
        <LoginForm />
      </div>
    </div>
  );
}
