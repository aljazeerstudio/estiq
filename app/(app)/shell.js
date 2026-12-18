"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  Building,
  Building2,
  CalendarClock,
  ChevronDown,
  IndianRupee,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Network,
  Search,
  Settings,
  UserRound,
  Users,
  IdCard,
  X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, useApi } from "@/lib/api";
import { MODULE_FEATURE } from "@/lib/plans";
import { Avatar, Badge, cx } from "@/components/ui";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommandPalette } from "@/components/command-palette";
import { SessionProvider, useSession } from "@/components/session";

// The sidebar, as in the reference: numbered groups, count badges, WhatsApp marked as a demo.
const NAV = [
  { group: "Overview", items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutGrid }] },
  {
    group: "Sales",
    items: [
      { href: "/leads", label: "Leads", icon: Users, module: "leads", badge: "leads" },
      { href: "/customers", label: "Customers", icon: IdCard, module: "customers" },
      { href: "/follow-ups", label: "Follow-ups", icon: CalendarClock, module: "followups", badge: "followups" },
      { href: "/site-visits", label: "Site visits", icon: MapPin, module: "visits" },
    ],
  },
  {
    group: "Inventory",
    items: [
      { href: "/properties", label: "Properties", icon: Building, module: "properties" },
      { href: "/bookings", label: "Bookings & payments", icon: IndianRupee, module: "bookings" },
    ],
  },
  {
    group: "Engage",
    items: [
      { href: "/whatsapp", label: "WhatsApp", icon: MessageCircle, module: "whatsapp", badge: "whatsapp", tag: "Demo" },
      { href: "/reports", label: "Reports", icon: BarChart3, module: "reports" },
    ],
  },
  {
    group: "People",
    items: [
      { href: "/employees", label: "Employees", icon: UserRound, module: "employees" },
      { href: "/departments", label: "Departments & roles", icon: Network, module: "employees" },
    ],
  },
];

const QUICK = [
  { label: "New lead", href: "/leads?new=1", module: "leads" },
  { label: "Log a follow-up", href: "/follow-ups?new=1", module: "followups" },
  { label: "Schedule a site visit", href: "/site-visits?new=1", module: "visits" },
  { label: "New booking", href: "/bookings?new=1", module: "bookings" },
  { label: "New customer", href: "/customers?new=1", module: "customers" },
  { label: "New project", href: "/properties?new=1", module: "properties" },
];

// Section of the current page, for the top bar: "(02) Sales / Leads".
function locate(pathname) {
  for (const [i, g] of NAV.entries()) {
    for (const it of g.items) {
      if (pathname === it.href || pathname.startsWith(it.href + "/")) return { n: i + 1, group: g.group, label: it.label };
    }
  }
  if (pathname.startsWith("/settings")) return { n: NAV.length + 1, group: "Workspace", label: "Settings" };
  return null;
}

function NavItem({ item, active, count, locked, onNavigate }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cx(
        "group relative flex h-9 items-center gap-3 px-3 text-[0.86rem] transition-colors",
        active ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface-2/60 hover:text-ink"
      )}
    >
      {active && <motion.span layoutId="nav-active" className="absolute inset-y-1.5 left-0 w-[2px] bg-accent" transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} />}
      <Icon size={16} strokeWidth={active ? 2 : 1.6} className={active ? "text-ink" : "text-ink-3 group-hover:text-ink-2"} />
      <span className="flex-1 truncate">{item.label}</span>
      {locked ? (
        <Lock size={12} className="text-ink-3" aria-label="Not on your plan" />
      ) : (
        <>
          {item.tag && (
            <span className="border border-dashed border-line-strong px-1.5 py-px font-mono text-[0.6rem] uppercase tracking-[0.06em] text-ink-3">{item.tag}</span>
          )}
          {count > 0 && (
            <span className={cx("min-w-6 px-1.5 py-px text-center font-mono text-[0.68rem] tabular", active ? "bg-accent text-on-accent" : "bg-surface-3 text-ink-2")}>{count > 99 ? "99+" : count}</span>
          )}
        </>
      )}
    </Link>
  );
}

function SideNav({ onNavigate }) {
  const pathname = usePathname();
  const session = useSession();
  const { data: badges } = useApi("/badges", { refetchInterval: 60_000 });
  const isActive = (href) => pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-line-strong bg-surface-2">
          <Building2 size={18} strokeWidth={1.6} />
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold leading-tight" title={session.org.name}>
            {session.org.name}
          </p>
          <p className="truncate text-xs text-ink-3">{session.user.isOwner || session.role?.name === "Administrator" ? "Company Admin Console" : session.role?.name ?? "Member"}</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {NAV.map((g, gi) => {
          const items = g.items.filter((it) => !it.module || session.can(it.module));
          if (!items.length) return null;
          return (
            <div key={g.group} className="mb-4">
              <p className="label mb-1.5 px-3 text-ink-3">
                <span className="text-accent-ink">({String(gi + 1).padStart(2, "0")})</span> {g.group}
              </p>
              <div className="space-y-px">
                {items.map((it) => (
                  <NavItem
                    key={it.href}
                    item={it}
                    active={isActive(it.href)}
                    count={it.badge ? badges?.[it.badge] : 0}
                    locked={MODULE_FEATURE[it.module] && !session.hasFeature(MODULE_FEATURE[it.module])}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line px-2 py-2">
        <NavItem item={{ href: "/settings", label: "Settings", icon: Settings }} active={isActive("/settings")} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

function AccountMenu() {
  const session = useSession();
  const router = useRouter();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    await api.post("/auth/logout");
    client.clear();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Account: ${session.user.name}`} className="flex h-9 items-center gap-2 px-1 hover:bg-surface-2">
        <Avatar name={session.user.name} size={28} />
        <ChevronDown size={13} className={cx("hidden text-ink-3 transition-transform sm:block", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-72 border border-line-strong bg-surface">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
            <Avatar name={session.user.name} size={38} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{session.user.name}</p>
              <p className="truncate text-xs text-ink-3">{session.user.email}</p>
              <p className="label mt-1 truncate text-ink-3">{session.user.isOwner ? "Owner" : session.role?.name}</p>
            </div>
          </div>
          <div className="border-b border-line px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="label text-ink-3">Plan</span>
              <span className="text-sm font-medium">{session.subscription.plan.name}</span>
            </div>
            {session.subscription.status === "trial" && <p className="mt-1 text-xs text-ink-3">Free trial · {session.subscription.daysLeft} day{session.subscription.daysLeft === 1 ? "" : "s"} left</p>}
          </div>
          <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-surface-2">
            <Settings size={14} className="text-ink-3" /> Settings & password
          </Link>
          <div className="flex items-center justify-between px-4 py-2 text-sm">
            <span className="text-ink-2">Theme</span>
            <ThemeToggle withLabel />
          </div>
          <button type="button" onClick={signOut} className="flex w-full items-center gap-2.5 border-t border-line px-4 py-2.5 text-left text-sm hover:bg-surface-2 hover:text-bad">
            <LogOut size={14} className="text-ink-3" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function PlanChip() {
  const { subscription } = useSession();
  if (subscription.status === "trial") {
    return (
      <Badge tone={subscription.daysLeft <= 2 ? "warn" : "accent"} className="hidden sm:inline-flex">
        Trial · {subscription.daysLeft}d left
      </Badge>
    );
  }
  return (
    <Badge tone="neutral" dot={false} className="hidden sm:inline-flex">
      {subscription.plan.name}
    </Badge>
  );
}

function Banner() {
  const { subscription } = useSession();
  const b = subscription.banner;
  if (!b || (subscription.status === "trial" && subscription.daysLeft > 2)) return null;
  return (
    <div className={cx("border-b px-4 py-2 text-center text-xs sm:px-6", b.tone === "bad" ? "border-bad/30 bg-bad-bg text-bad" : b.tone === "warn" ? "border-warn/30 bg-warn-bg text-warn" : "border-line bg-accent-soft text-accent-ink")}>
      {b.text}
      {subscription.status === "trial" && " · Contact Estiq to choose a plan and keep your data running."}
    </div>
  );
}

function ShellInner({ children }) {
  const pathname = usePathname();
  const session = useSession();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [paletteKey, setPaletteKey] = useState(0);
  const here = locate(pathname);
  const openPalette = () => {
    setPaletteKey((k) => k + 1);
    setPalette(true);
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((o) => {
          if (!o) setPaletteKey((k) => k + 1);
          return !o;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen lg:pl-[264px]">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-line bg-bg lg:flex">
        <div className="flex h-14 shrink-0 items-center border-b border-line px-4">
          <Link href="/dashboard" aria-label="Estiq home">
            <Logo />
          </Link>
        </div>
        <div className="min-h-0 flex-1">
          <SideNav />
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-y-0 left-0 flex w-[280px] flex-col border-r border-line bg-bg"
            >
              <div className="flex h-14 items-center justify-between border-b border-line px-4">
                <Logo />
                <button onClick={() => setDrawer(false)} aria-label="Close menu" className="p-1.5 hover:bg-surface-2">
                  <X size={18} />
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <SideNav onNavigate={() => setDrawer(false)} />
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-md">
        <div className="flex h-14 items-center gap-3 px-3 sm:px-6">
          <button onClick={() => setDrawer(true)} aria-label="Open menu" className="p-2 hover:bg-surface-2 lg:hidden">
            <Menu size={18} />
          </button>
          <div className="hidden min-w-0 items-center gap-2 md:flex">
            {here && (
              <span className="label truncate text-ink-3">
                <span className="text-accent-ink">({String(here.n).padStart(2, "0")})</span> {here.group} <span className="mx-1 text-line-strong">/</span> <span className="text-ink">{here.label}</span>
              </span>
            )}
          </div>
          <button
            onClick={openPalette}
            className="ml-auto flex h-9 w-full max-w-[360px] items-center gap-2.5 border border-line-strong bg-surface px-3 text-sm text-ink-3 transition-colors hover:border-ink-3 md:ml-6 md:mr-auto"
          >
            <Search size={14} />
            <span className="flex-1 truncate text-left">Search or create</span>
            <kbd className="hidden border border-line px-1.5 font-mono text-[0.65rem] sm:block">Ctrl K</kbd>
          </button>
          <div className="flex items-center gap-1.5">
            <PlanChip />
            <ThemeToggle className="hidden sm:inline-flex" />
            <AccountMenu />
          </div>
        </div>
        <Banner />
      </header>

      <main className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</main>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-5 sm:px-6 lg:px-10">
        <span className="label text-ink-3">Estiq · Real estate CRM</span>
        <span className="label text-ink-3">Powered by Lasan Labs</span>
      </footer>

      <CommandPalette key={paletteKey} open={palette} onClose={() => setPalette(false)} actions={QUICK.filter((q) => session.can(q.module, "manage"))} />
    </div>
  );
}

export function Shell({ session, children }) {
  return (
    <SessionProvider value={session}>
      <ShellInner>{children}</ShellInner>
    </SessionProvider>
  );
}
