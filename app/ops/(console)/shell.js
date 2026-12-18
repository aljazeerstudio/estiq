"use client";

import { createContext, useContext, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { BellRing, Building2, KeyRound, LayoutGrid, LogOut, Menu, Users, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, useApi } from "@/lib/api";
import { Avatar, cx } from "@/components/ui";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

const OpsContext = createContext(null);
export const useOps = () => useContext(OpsContext);

const NAV = [
  { href: "/ops", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/ops/workspaces", label: "Workspaces", icon: Building2 },
  { href: "/ops/follow-ups", label: "Follow-ups", icon: BellRing, badge: true },
  { href: "/ops/team", label: "Ops team", icon: Users },
];

function Nav({ onNavigate }) {
  const pathname = usePathname();
  const { data } = useApi("/ops/overview", { refetchInterval: 60_000 });
  return (
    <nav className="space-y-px px-2 py-3">
      <p className="label mb-1.5 px-3 text-ink-3">
        <span className="text-accent-ink">(00)</span> Console
      </p>
      {NAV.map((it, i) => {
        const active = it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + "/");
        const Icon = it.icon;
        const count = it.badge ? data?.queueSize : 0;
        return (
          <Link key={it.href} href={it.href} onClick={onNavigate} className={cx("relative flex h-10 items-center gap-3 px-3 text-[0.88rem]", active ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface-2/60")}>
            {active && <span className="absolute inset-y-2 left-0 w-[2px] bg-accent" />}
            <span className="label w-5 text-ink-3">{String(i + 1).padStart(2, "0")}</span>
            <Icon size={16} strokeWidth={1.7} className={active ? "text-ink" : "text-ink-3"} />
            <span className="flex-1">{it.label}</span>
            {count > 0 && <span className="bg-bad px-1.5 font-mono text-[0.68rem] text-white">{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function OpsShell({ admin, children }) {
  const router = useRouter();
  const client = useQueryClient();
  const [drawer, setDrawer] = useState(false);
  const signOut = async () => {
    await api.post("/ops/logout");
    client.clear();
    router.replace("/ops/login");
  };

  const side = (onNavigate) => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center border-b border-line px-4">
        <Logo product="Ops" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Nav onNavigate={onNavigate} />
      </div>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 px-1">
          <Avatar name={admin.name} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{admin.name}</p>
            <p className="label truncate text-ink-3">{admin.role === "admin" ? "Ops admin" : "Ops staff"}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-px border border-line bg-line text-xs">
          <Link href="/ops/password" className="flex items-center justify-center gap-1.5 bg-surface py-2 text-ink-2 hover:text-ink">
            <KeyRound size={12} /> Password
          </Link>
          <button onClick={signOut} className="flex items-center justify-center gap-1.5 bg-surface py-2 text-ink-2 hover:text-bad">
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <OpsContext.Provider value={admin}>
      <div className="min-h-screen lg:pl-[248px]">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line bg-bg lg:block">{side()}</aside>
        <AnimatePresence>
          {drawer && (
            <div className="fixed inset-0 z-50 lg:hidden">
              <motion.div className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
              <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-y-0 left-0 w-[264px] border-r border-line bg-bg">
                <button onClick={() => setDrawer(false)} className="absolute right-3 top-4 p-1" aria-label="Close menu">
                  <X size={18} />
                </button>
                {side(() => setDrawer(false))}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-bg/85 px-3 backdrop-blur-md sm:px-6">
          <button onClick={() => setDrawer(true)} className="p-2 lg:hidden" aria-label="Open menu">
            <Menu size={18} />
          </button>
          <span className="label text-ink-3">
            Estiq Ops <span className="mx-1 text-line-strong">/</span> internal
          </span>
          <div className="ml-auto">
            <ThemeToggle withLabel />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</main>
      </div>
    </OpsContext.Provider>
  );
}
