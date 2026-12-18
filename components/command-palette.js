"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { CornerDownLeft, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { cx } from "@/components/ui";

function Highlight({ text, query }) {
  const words = query.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length || !text) return text;
  const re = new RegExp(`(${words.join("|")})`, "gi");
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i} className="bg-transparent text-accent-ink">{part}</mark> : part));
}

/** Ctrl+K: search what this user may see, or jump to quick-create. */
export function CommandPalette({ open, onClose, actions }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState("");
  const [active, setActive] = useState(0);
  const [pending, startTransition] = useTransition();
  const latest = useRef(0);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const t = setTimeout(() => {
      const id = ++latest.current;
      startTransition(async () => {
        const found = await api.get(`/search?q=${encodeURIComponent(term)}`).catch(() => []);
        if (id !== latest.current) return;
        setResults(found);
        setSearched(term);
        setActive(0);
      });
    }, 140);
    return () => clearTimeout(t);
  }, [term]);

  const items = term.length < 2 ? actions.map((a) => ({ ...a, type: "Action", id: a.href })) : results;
  const go = (item) => {
    if (!item) return;
    onClose();
    router.push(item.href);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(items[active]);
    } else if (e.key === "Escape") onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
          <motion.div className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-label="Search"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-xl border border-line-strong bg-surface"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search size={16} className="text-ink-3" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search leads, customers, bookings, projects…"
                className="h-13 flex-1 bg-transparent py-4 text-[0.95rem] outline-none placeholder:text-ink-3"
                aria-label="Search"
              />
              {pending && <span className="h-3 w-3 animate-spin border border-line-strong border-t-accent" />}
            </div>
            <ul className="max-h-[52vh] overflow-y-auto py-2" role="listbox">
              {term.length < 2 && <li className="label px-4 pb-1.5 pt-1 text-ink-3">Quick create</li>}
              {items.map((item, i) => (
                <li key={item.type + item.id} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(item)}
                    className={cx("flex w-full items-center gap-3 border-l-2 px-4 py-2.5 text-left text-sm", i === active ? "border-accent bg-surface-2" : "border-transparent")}
                  >
                    {item.type === "Action" ? <Plus size={14} className="text-ink-3" /> : <span className="label w-20 shrink-0 text-ink-3">{item.type}</span>}
                    <span className="min-w-0 flex-1 truncate">
                      {item.type === "Action" ? item.label : <Highlight text={item.label} query={searched} />}
                      {item.sub && <span className="ml-2 text-ink-3">{item.sub}</span>}
                    </span>
                    {i === active && <CornerDownLeft size={13} className="text-ink-3" />}
                  </button>
                </li>
              ))}
              {term.length >= 2 && !pending && searched === term && results.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-3">No matches for “{term}”</li>}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
