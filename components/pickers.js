"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { api, useApi } from "@/lib/api";
import { Input, Select, cx } from "@/components/ui";

/** Workspace lookups (people, projects, departments, roles), cached. */
export function useOptions() {
  const { data } = useApi("/options", { staleTime: 60_000 });
  return data ?? { users: [], projects: [], departments: [], roles: [] };
}

export function UserSelect({ name = "assignedTo", defaultValue, placeholder = "Me", ...props }) {
  const { users } = useOptions();
  return (
    <Select name={name} defaultValue={defaultValue ?? ""} placeholder={placeholder} {...props}>
      {users.map((u) => (
        <option key={u.id} value={u.id}>
          {u.name}
        </option>
      ))}
    </Select>
  );
}

export function ProjectSelect({ name = "projectId", defaultValue, placeholder = "No project", ...props }) {
  const { projects } = useOptions();
  return (
    <Select name={name} defaultValue={defaultValue ?? ""} placeholder={placeholder} {...props}>
      {projects.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.locality ? ` · ${p.locality}` : ""}
        </option>
      ))}
    </Select>
  );
}

/**
 * Type-ahead picker for a lead or customer. Submits its id in a hidden input named `name`.
 * `kind`: "leads" | "customers".
 */
export function RecordPicker({ kind = "leads", name, initial, onChange, placeholder }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(initial ?? null);
  const [rows, setRows] = useState([]);
  const box = useRef(null);

  useEffect(() => {
    if (picked) return;
    const t = setTimeout(async () => {
      const path = kind === "leads" ? `/leads?q=${encodeURIComponent(query)}&status=open` : `/customers?q=${encodeURIComponent(query)}`;
      const data = await api.get(path).catch(() => null);
      setRows((kind === "leads" ? data?.rows : data)?.slice(0, 8) ?? []);
    }, 150);
    return () => clearTimeout(t);
  }, [query, kind, picked]);

  useEffect(() => {
    const close = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const choose = (r) => {
    setPicked(r);
    setOpen(false);
    onChange?.(r);
  };

  return (
    <div ref={box} className="relative">
      <input type="hidden" name={name} value={picked?.id ?? ""} />
      {picked ? (
        <div className="flex h-10 items-center justify-between border border-line-strong bg-surface px-3 text-sm">
          <span className="truncate">
            {picked.name}
            {picked.phone && <span className="ml-2 text-ink-3">{picked.phone}</span>}
          </span>
          <button type="button" onClick={() => choose(null)} aria-label="Clear" className="text-ink-3 hover:text-ink">
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} onFocus={() => setOpen(true)} placeholder={placeholder ?? `Search ${kind}…`} className="pl-9" />
        </div>
      )}
      {open && !picked && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto border border-line-strong bg-surface">
          {rows.length === 0 && <li className="px-3 py-3 text-sm text-ink-3">No matches</li>}
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => choose(r)} className={cx("flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-surface-2")}>
                <span className="truncate">{r.name}</span>
                <span className="shrink-0 text-xs text-ink-3">{r.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
