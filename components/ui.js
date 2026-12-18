"use client";

import { forwardRef, useEffect, useId, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, Copy, Loader2, Lock, X } from "lucide-react";
import { initials, pad2 } from "@/lib/format";
import { cx } from "@/lib/cx";

export { cx };

// ---------- Type ----------

/** Small uppercase mono label. */
export function Label({ className, children, as: Tag = "span" }) {
  return <Tag className={cx("label text-ink-3", className)}>{children}</Tag>;
}

/** "(01) Overview": the studio's numbered section marker. */
export function Index({ n, children, className }) {
  return (
    <span className={cx("label text-ink-3", className)}>
      <span className="text-accent-ink">({pad2(n)})</span> {children}
    </span>
  );
}

export function PageHeader({ index, section, title, description, actions, meta }) {
  return (
    <header className="mb-7 flex flex-col gap-5 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {section && <Index n={index}>{section}</Index>}
        <h1 className="reveal font-display mt-3 text-[clamp(1.9rem,3.4vw,2.9rem)] leading-[0.98]">
          <span>{title}</span>
        </h1>
        {description && <p className="fade-up mt-3 max-w-2xl text-[0.95rem] text-ink-3">{description}</p>}
        {meta && <div className="mt-3">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

// ---------- Buttons ----------

const BUTTON = {
  primary: "bg-ink text-inverse hover:bg-ink/85 border border-ink",
  accent: "bg-accent text-on-accent hover:opacity-90 border border-accent",
  secondary: "border border-line-strong bg-transparent text-ink hover:bg-surface-2",
  ghost: "border border-transparent text-ink-2 hover:bg-surface-2 hover:text-ink",
  danger: "border border-bad/40 text-bad hover:bg-bad-bg",
};

export const Button = forwardRef(function Button(
  { variant = "secondary", size = "md", loading, icon: Icon, className, children, disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={props.type ?? "button"}
      disabled={disabled || loading}
      className={cx(
        "inline-flex shrink-0 select-none items-center justify-center gap-2 font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[0.8rem]" : size === "lg" ? "h-12 px-6 text-[0.95rem]" : "h-10 px-4 text-[0.85rem]",
        BUTTON[variant],
        className
      )}
      {...props}
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : Icon ? <Icon size={15} strokeWidth={1.8} /> : null}
      {children}
    </button>
  );
});

export function IconButton({ icon: Icon, label, className, size = 16, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx("inline-flex h-8 w-8 shrink-0 items-center justify-center text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink", className)}
      {...props}
    >
      <Icon size={size} strokeWidth={1.7} />
    </button>
  );
}

// ---------- Forms ----------

const control =
  "w-full border border-line-strong bg-surface px-3 text-[0.875rem] text-ink outline-none transition-colors placeholder:text-ink-3/70 focus:border-accent focus:ring-0 disabled:opacity-60";

export function Field({ label, hint, error, children, className, required }) {
  return (
    <label className={cx("block", className)}>
      {label && (
        <span className="label mb-1.5 block text-ink-3">
          {label}
          {required && <span className="text-accent-ink"> *</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-bad">{error}</span>}
    </label>
  );
}

export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cx(control, "h-10", className)} {...props} />;
});

export const Textarea = forwardRef(function Textarea({ className, rows = 3, ...props }, ref) {
  return <textarea ref={ref} rows={rows} className={cx(control, "py-2 leading-relaxed", className)} {...props} />;
});

export const Select = forwardRef(function Select({ className, children, placeholder, ...props }, ref) {
  return (
    <select ref={ref} className={cx(control, "select-chevron h-10 appearance-none pr-8", className)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {children}
    </select>
  );
});

export function Checkbox({ label, className, ...props }) {
  return (
    <label className={cx("inline-flex cursor-pointer items-center gap-2.5 text-sm", className)}>
      <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" {...props} />
      <span>{label}</span>
    </label>
  );
}

/**
 * A selectable card (radio). Selected: accent wash, accent outline and a filled marker, so the choice
 * is obvious. Background classes are exclusive, never stacked, so the selected one always wins.
 */
export function ChoiceCard({ name, value, checked, onChange, title, hint, children, className }) {
  return (
    <label
      className={cx(
        "relative block cursor-pointer p-3.5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-[1.5px] has-[:focus-visible]:outline-accent",
        checked ? "z-[1] bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-surface hover:bg-surface-2",
        className
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      <span className={cx("absolute right-3 top-3 flex h-3.5 w-3.5 items-center justify-center border", checked ? "border-accent" : "border-line-strong")} aria-hidden>
        {checked && <span className="h-1.5 w-1.5 bg-accent" />}
      </span>
      <span className={cx("block pr-6 text-sm", checked ? "font-semibold text-ink" : "text-ink-2")}>{title}</span>
      {hint && <span className="mt-0.5 block text-[0.72rem] leading-snug text-ink-3">{hint}</span>}
      {children}
    </label>
  );
}

/** Two-column (or more) form grid. */
export function FormGrid({ children, cols = 2, className }) {
  return <div className={cx("grid gap-4", cols === 2 ? "sm:grid-cols-2" : cols === 3 ? "sm:grid-cols-3" : "", className)}>{children}</div>;
}

export function FormError({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 border border-bad/30 bg-bad-bg px-3 py-2.5 text-sm text-bad">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
      <span>{error.message ?? String(error)}</span>
    </div>
  );
}

// ---------- Badges ----------

const TONE = {
  neutral: "text-ink-2 border-line-strong",
  accent: "text-accent-ink border-accent/40 bg-accent-soft",
  good: "text-good border-good/30 bg-good-bg",
  warn: "text-warn border-warn/30 bg-warn-bg",
  bad: "text-bad border-bad/30 bg-bad-bg",
};
const DOT = { neutral: "bg-ink-3", accent: "bg-accent", good: "bg-good", warn: "bg-warn", bad: "bg-bad" };

export function Badge({ tone = "neutral", children, className, dot = true, dashed }) {
  return (
    <span
      className={cx(
        "inline-flex h-[22px] items-center gap-1.5 border px-2 font-mono text-[0.65rem] uppercase tracking-[0.06em] whitespace-nowrap",
        dashed && "border-dashed",
        TONE[tone],
        className
      )}
    >
      {dot && <span className={cx("h-1.5 w-1.5 rounded-full", DOT[tone])} aria-hidden />}
      {children}
    </span>
  );
}

// ---------- Layout pieces ----------

/** A section of a page: mono header row over a hairline, no card chrome. */
export function Panel({ index, title, action, children, className, bodyClassName, flush }) {
  return (
    <section className={cx("border border-line bg-surface", className)}>
      {(title || action) && (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          {index !== undefined ? <Index n={index}>{title}</Index> : <Label>{title}</Label>}
          {action}
        </div>
      )}
      <div className={cx(!flush && "p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/** A row of figures split by hairlines. */
export function Stats({ children, className }) {
  return <div className={cx("grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4", className)}>{children}</div>;
}

export function Stat({ label, value, sub, delta, tone }) {
  return (
    <div className="flex min-h-[124px] flex-col justify-between gap-3 bg-surface p-4 sm:p-5">
      <Label>{label}</Label>
      <div>
        <div className={cx("font-display tabular text-[clamp(1.6rem,2.6vw,2.3rem)] leading-none", tone === "bad" && "text-bad")}>{value}</div>
        {(sub || delta) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-3">
            {delta}
            {sub && <span>{sub}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/** +12% vs last month, coloured by direction (good when up, unless `invert`). */
export function Delta({ now, before, invert }) {
  if (!before && !now) return <span className="font-mono">—</span>;
  if (!before) return <span className="font-mono text-good">new</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className={cx("font-mono", pct === 0 ? "text-ink-3" : good ? "text-good" : "text-bad")}>
      {up ? "↑" : "↓"} {Math.abs(pct)}%
    </span>
  );
}

// ---------- Tables ----------

export function Table({ children, className }) {
  return (
    <div className={cx("overflow-x-auto", className)}>
      <table className="w-full border-collapse text-left text-[0.85rem]">{children}</table>
    </div>
  );
}
export function Th({ children, className, align, ...props }) {
  return (
    <th className={cx("label h-10 border-b border-line px-4 font-normal whitespace-nowrap text-ink-3", align === "right" && "text-right", className)} {...props}>
      {children}
    </th>
  );
}
export function Td({ children, className, align, ...props }) {
  return (
    <td className={cx("border-b border-line px-4 py-3 align-middle", align === "right" && "text-right tabular", className)} {...props}>
      {children}
    </td>
  );
}
export function Tr({ children, onClick, className }) {
  return (
    <tr onClick={onClick} className={cx("transition-colors", onClick && "cursor-pointer hover:bg-surface-2", className)}>
      {children}
    </tr>
  );
}

// ---------- Tabs ----------

export function Tabs({ value, onChange, items, className }) {
  return (
    <div role="tablist" className={cx("flex gap-1 overflow-x-auto border-b border-line", className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cx(
              "relative -mb-px flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-[0.85rem] transition-colors",
              active ? "border-accent text-ink" : "border-transparent text-ink-3 hover:text-ink"
            )}
          >
            {it.label}
            {it.count !== undefined && <span className={cx("font-mono text-[0.7rem]", active ? "text-accent-ink" : "text-ink-3")}>{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- States ----------

export function Spinner({ className }) {
  return <Loader2 size={18} className={cx("animate-spin text-ink-3", className)} />;
}

export function Loading({ label = "Loading", className }) {
  return (
    <div className={cx("flex min-h-40 items-center justify-center gap-3 text-ink-3", className)}>
      <span className="relative h-8 w-px overflow-hidden bg-line">
        <span className="absolute inset-x-0 top-0 h-2 bg-accent" style={{ animation: "tick 1.2s var(--ease-in-out) infinite" }} />
      </span>
      <span className="label">{label}</span>
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cx("animate-pulse bg-surface-2", className)} />;
}

export function Empty({ icon: Icon, title, body, action, className }) {
  return (
    <div className={cx("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {Icon && (
        <span className="mb-4 flex h-11 w-11 items-center justify-center border border-line text-ink-3">
          <Icon size={18} strokeWidth={1.6} />
        </span>
      )}
      <p className="font-display text-lg">{title}</p>
      {body && <p className="mt-1.5 max-w-sm text-sm text-ink-3">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }) {
  if (error?.code === "upgrade") return <Upgrade message={error.message} />;
  return (
    <div className="flex flex-col items-center justify-center gap-3 border border-bad/30 bg-bad-bg px-6 py-10 text-center">
      <AlertTriangle size={18} className="text-bad" />
      <p className="text-sm text-bad">{error?.message ?? "Couldn't load this."}</p>
      {retry && (
        <Button size="sm" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Upgrade({ message, feature }) {
  return (
    <div className="flex flex-col items-start gap-4 border border-line bg-surface p-8">
      <span className="flex h-11 w-11 items-center justify-center border border-accent/40 text-accent-ink">
        <Lock size={17} strokeWidth={1.7} />
      </span>
      <div>
        <Label>Upgrade required</Label>
        <p className="font-display mt-2 text-2xl">{feature ?? "Not on your plan"}</p>
        <p className="mt-2 max-w-lg text-sm text-ink-3">{message}</p>
      </div>
      <p className="text-sm text-ink-2">Your workspace admin can ask Estiq to change the plan; it takes effect at once.</p>
    </div>
  );
}

// ---------- People ----------

export function Avatar({ name, size = 30, className }) {
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center border border-line-strong bg-surface-2 font-mono text-ink-2", className)}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36) }}
      aria-hidden
    >
      {initials(name) || "·"}
    </span>
  );
}

// ---------- Overlays ----------

function useEscape(open, onClose) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
}

const noSubscribe = () => () => {};

function Portal({ children }) {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  return mounted ? createPortal(children, document.body) : null;
}

/** A value fixed at first render (e.g. "now" for default form times) without an impure render. */
export function useInitial(fn) {
  const [value] = useState(fn);
  return value;
}

/**
 * Opens something when the page is reached with a flag in the URL (e.g. /leads?new=1), then cleans
 * the URL. Returns [open, setOpen].
 */
export function useUrlFlag(params, router, name, path) {
  const [open, setOpen] = useState(() => params.get(name) === "1");
  useEffect(() => {
    if (params.get(name) === "1") router.replace(path);
  }, [params, router, name, path]);
  return [open, setOpen];
}

export function Modal({ open, onClose, title, index, children, footer, width = 560 }) {
  useEscape(open, onClose);
  const id = useId();
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-3 py-[6vh]">
            <motion.div className="fixed inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full border border-line-strong bg-surface"
              style={{ maxWidth: width }}
            >
              <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
                <div className="min-w-0">
                  {index !== undefined && <Index n={index}>{title}</Index>}
                  <h2 id={id} className={cx("font-display truncate text-xl", index !== undefined && "mt-1.5")}>
                    {title}
                  </h2>
                </div>
                <IconButton icon={X} label="Close" onClick={onClose} />
              </div>
              <div className="px-5 py-5">{children}</div>
              {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

export function Confirm({ open, onClose, onConfirm, title, body, confirmLabel = "Confirm", danger, loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width={440}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-2">{body}</p>
    </Modal>
  );
}

// ---------- Credentials ----------

export function CopyButton({ value, label = "Copy" }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="inline-flex h-7 items-center gap-1.5 border border-line px-2 text-xs text-ink-3 hover:text-ink"
    >
      {done ? <Check size={13} className="text-good" /> : <Copy size={13} />}
      {done ? "Copied" : label}
    </button>
  );
}

/** Sign-in details shown once after creating an account or resetting a password. */
export function Credentials({ credentials, note }) {
  const lines = [
    credentials.workspace && ["Workspace", credentials.workspace],
    ["Name", credentials.name],
    ["Email", credentials.email],
    ["Temporary password", credentials.password],
    credentials.signInUrl && ["Sign in at", credentials.signInUrl],
  ].filter(Boolean);
  const text = lines.map(([k, v]) => `${k}: ${v}`).join("\n");
  return (
    <div className="space-y-4">
      <div className="border border-accent/40 bg-accent-soft">
        {lines.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5 last:border-b-0">
            <Label>{k}</Label>
            <span className={cx("truncate text-right text-sm", k === "Temporary password" && "font-mono text-base tracking-wide")}>{v}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-3">{note ?? "Shown once. They'll be asked to choose their own password at first sign-in."}</p>
        <CopyButton value={text} label="Copy all" />
      </div>
    </div>
  );
}
