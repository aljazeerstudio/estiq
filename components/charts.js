"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cx } from "@/lib/cx";

// Chart rules (dataviz method): one series = the accent, no legend; categorical slots c1..c4 in fixed
// order, always with a legend that prints the numbers; thin marks with a 2px surface gap; recessive
// grid; a hover tooltip on every mark; text in text inks, never in series colours.

function TooltipBox({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="border border-line-strong bg-surface px-3 py-2 text-xs">
      <p className="label text-ink-3">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="mt-1 flex items-center gap-2 tabular">
          <span className="h-2 w-2" style={{ background: p.color }} aria-hidden />
          <span className="text-ink">{format ? format(p.value) : p.value}</span>
        </p>
      ))}
    </div>
  );
}

/** Vertical bars over time (one measure). */
export function TrendBars({ data, format, height = 220, color = "var(--accent)" }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--axis)" }} tick={{ fill: "var(--ink-3)", fontSize: 11, fontFamily: "var(--font-mono)" }} />
          <YAxis
            width={56}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--ink-3)", fontSize: 11, fontFamily: "var(--font-mono)" }}
            tickFormatter={(v) => (format ? format(v) : v)}
            allowDecimals={false}
          />
          <Tooltip cursor={{ fill: "var(--accent-soft)" }} content={<TooltipBox format={format} />} />
          <Bar dataKey="value" fill={color} radius={[2, 2, 0, 0]} maxBarSize={44} isAnimationActive animationDuration={700} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Ranked horizontal bars in plain HTML, values printed at the end of each row. */
export function BarList({ rows, format = (v) => v, max, emptyLabel = "No data yet" }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink-3">{emptyLabel}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${format(r.value)}${r.sub ? ` · ${r.sub}` : ""}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-ink-2">{r.label}</span>
            <span className="shrink-0 tabular">
              {format(r.value)}
              {r.sub && <span className="ml-2 text-xs text-ink-3">{r.sub}</span>}
            </span>
          </div>
          <div className="h-1.5 w-full bg-surface-2">
            <div className="h-full bg-accent transition-[width] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ width: `${Math.max(r.value ? 1.5 : 0, (r.value / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A funnel as stepped horizontal bars with conversion from the previous step. */
export function Funnel({ steps }) {
  const top = Math.max(1, steps[0]?.n ?? 1);
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].n : null;
        const rate = prev ? Math.round((s.n / prev) * 100) : null;
        return (
          <li key={s.label} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-sm" title={`${s.label}: ${s.n}`}>
            <span className="truncate text-ink-2">{s.label}</span>
            <div className="h-6 bg-surface-2">
              <div className="h-full bg-accent transition-[width] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ width: `${Math.max(s.n ? 1 : 0, (s.n / top) * 100)}%`, opacity: 1 - i * 0.1 }} />
            </div>
            <span className="w-24 text-right tabular">
              {s.n}
              {rate !== null && <span className="ml-2 font-mono text-[0.7rem] text-ink-3">{rate}%</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export const SERIES = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)"];

/** One 100% bar split into segments with 2px gaps. `segments`: [{ label, value, color }] */
export function StackBar({ segments, height = 10, className }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  if (!total) return <div className={cx("bg-surface-2", className)} style={{ height }} />;
  return (
    <div className={cx("flex w-full gap-[2px]", className)} style={{ height }} role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(", ")}>
      {segments
        .filter((s) => s.value > 0)
        .map((s) => (
          <div key={s.label} title={`${s.label}: ${s.value}`} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} className="h-full min-w-[3px]" />
        ))}
    </div>
  );
}

export function Legend({ items, className }) {
  return (
    <div className={cx("flex flex-wrap gap-x-4 gap-y-1.5", className)}>
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-xs text-ink-2">
          <span className="h-2 w-2" style={{ background: it.color }} aria-hidden />
          {it.label}
          {it.value !== undefined && <span className="tabular text-ink">{it.value}</span>}
        </span>
      ))}
    </div>
  );
}
