import type { Metadata } from "next";
import "../globals.css";

export const metadata: Metadata = { title: "Statistics · Ku ta blej?", robots: { index: false, follow: false } };

export default function StatsRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas text-sm text-ink antialiased">{children}</body>
    </html>
  );
}
