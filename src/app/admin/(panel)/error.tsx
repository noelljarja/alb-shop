"use client";

/** Shown when an admin page or button action fails, instead of a blank or unchanged page. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
      <p className="font-semibold">⚠ That didn't work.</p>
      <p className="text-sm">
        {error.message && !error.message.startsWith("An error occurred in the Server Components render")
          ? error.message
          : "The server reported an error. The details are in the hosting logs (hPanel → Node.js → Logs)."}
        {error.digest && <span className="block text-xs opacity-70">Error id: {error.digest}</span>}
      </p>
      <button onClick={reset} className="rounded-md border border-red-300 bg-white px-3 py-1.5 font-medium hover:border-red-500">
        Try again
      </button>
    </div>
  );
}
