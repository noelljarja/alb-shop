import Link from "next/link";
import type { Period } from "@/lib/stats";

export const fmt = (v: number) => new Intl.NumberFormat("en-GB").format(Math.round(v));
export const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "–");

export function Panel({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-stone-500">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Headline number with the change against the previous period. */
export function StatTile({ label, value, previous, days }: { label: string; value: number; previous: number; days: number }) {
  const change = previous > 0 ? ((value - previous) / previous) * 100 : null;
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{fmt(value)}</p>
      <p className="mt-0.5 text-xs text-stone-500">
        {change === null ? `no data for the ${days} days before` : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change).toFixed(0)}% vs previous ${days} days`}
      </p>
    </div>
  );
}

/** Period switch: keeps the other query parameters. */
export function PeriodSwitch({ path, days, extra = {} }: { path: string; days: Period; extra?: Record<string, string> }) {
  return (
    <div className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5 text-xs font-medium">
      {[7, 30, 90].map((d) => (
        <Link
          key={d}
          href={`${path}?${new URLSearchParams({ ...extra, days: String(d) })}`}
          className={`rounded-md px-2.5 py-1 ${d === days ? "bg-ink text-white" : "text-stone-600 hover:text-ink"}`}
        >
          {d} days
        </Link>
      ))}
    </div>
  );
}

/**
 * Daily column chart for one measure (single series: no legend). Each column has a hover
 * tooltip (SVG <title>), and the numbers are available as a table below.
 */
export function DailyBars({ label, color, points }: { label: string; color: string; points: { day: string; value: number }[] }) {
  const W = 640;
  const H = 160;
  const pad = { top: 12, right: 4, bottom: 20, left: 36 };
  const max = Math.max(1, ...points.map((p) => p.value));
  const step = (W - pad.left - pad.right) / points.length;
  const barW = Math.max(2, step - 2); // 2px gap between columns
  const y = (v: number) => pad.top + (H - pad.top - pad.bottom) * (1 - v / max);
  const baseline = H - pad.bottom;
  const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${label} per day`}>
        <line x1={pad.left} x2={W - pad.right} y1={y(max)} y2={y(max)} stroke="#e7e5e4" />
        <text x={pad.left - 6} y={y(max) + 4} textAnchor="end" className="fill-stone-500 text-[10px]">{fmt(max)}</text>
        <text x={pad.left - 6} y={baseline + 4} textAnchor="end" className="fill-stone-500 text-[10px]">0</text>
        {points.map((p, i) => {
          const x = pad.left + i * step + 1;
          const top = y(p.value);
          const h = baseline - top;
          return (
            <g key={p.day}>
              {/* Bigger invisible hit target than the mark */}
              <rect x={x - 1} y={pad.top} width={step} height={baseline - pad.top} fill="transparent">
                <title>{`${short(p.day)}: ${fmt(p.value)} ${label.toLowerCase()}`}</title>
              </rect>
              {p.value > 0 && (
                <path
                  pointerEvents="none"
                  fill={color}
                  d={`M${x},${baseline} V${top + Math.min(4, h)} q0,-${Math.min(4, h)} ${Math.min(4, barW / 2)},-${Math.min(4, h)} H${x + barW - Math.min(4, barW / 2)} q${Math.min(4, barW / 2)},0 ${Math.min(4, barW / 2)},${Math.min(4, h)} V${baseline} Z`}
                />
              )}
            </g>
          );
        })}
        <line x1={pad.left} x2={W - pad.right} y1={baseline} y2={baseline} stroke="#a8a29e" />
        <text x={pad.left} y={H - 4} className="fill-stone-500 text-[10px]">{short(points[0].day)}</text>
        <text x={W - pad.right} y={H - 4} textAnchor="end" className="fill-stone-500 text-[10px]">{short(points[points.length - 1].day)}</text>
      </svg>
      <details className="mt-1 text-xs text-stone-500">
        <summary className="cursor-pointer">Show as table</summary>
        <table className="mt-2 w-full max-w-xs">
          <tbody>
            {points.map((p) => (
              <tr key={p.day} className="border-t border-stone-100">
                <td className="py-0.5">{short(p.day)}</td>
                <td className="text-right tabular-nums text-ink">{fmt(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** A table row value with a thin inline bar (magnitude, one hue). */
export function BarCell({ value, max, color = "#4164FE" }: { value: number; max: number; color?: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 shrink-0 rounded-full bg-stone-100">
        <div className="h-2 rounded-full" style={{ width: `${max > 0 ? Math.max(2, (value / max) * 100) : 0}%`, background: value > 0 ? color : "transparent" }} />
      </div>
      <span className="tabular-nums">{fmt(value)}</span>
    </div>
  );
}
