import type { Metadata } from "next";
import "../globals.css";

export const metadata: Metadata = { title: "Admin · Dyqane Shqip", robots: { index: false, follow: false } };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-100 text-sm text-stone-900 antialiased">{children}</body>
    </html>
  );
}
