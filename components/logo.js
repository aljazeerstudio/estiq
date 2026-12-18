import { cx } from "@/lib/cx";

/** The Estiq mark: three rising blocks (a skyline, a bar chart) with the cyan accent on top. */
export function Mark({ size = 22, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="2" y="12" width="5.5" height="10" fill="currentColor" />
      <rect x="9.25" y="7" width="5.5" height="15" fill="currentColor" />
      <rect x="16.5" y="2" width="5.5" height="20" fill="var(--accent)" />
    </svg>
  );
}

export function Logo({ size = 22, product, className }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <Mark size={size} />
      <span className="font-display font-wide text-[1.15rem] leading-none tracking-[-0.04em]">estiq</span>
      {product && <span className="label border-l border-line-strong pl-2.5 text-ink-3">{product}</span>}
    </span>
  );
}
