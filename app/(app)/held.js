"use client";

import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { api } from "@/lib/api";
import { PLANS, PLAN_KEYS, TRIAL_DAYS } from "@/lib/plans";
import { money } from "@/lib/format";
import { Button, Index, Label, cx } from "@/components/ui";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

/** Shown instead of the dashboard when the free trial has ended or the subscription was cancelled. */
export function Held({ session }) {
  const router = useRouter();
  const { subscription, org, user } = session;
  const signOut = async () => {
    await api.post("/auth/logout");
    router.replace("/login");
  };
  const trial = subscription.status === "trial";

  return (
    <div className="min-h-screen">
      <header className="flex h-14 items-center justify-between border-b border-line px-4 sm:px-8">
        <Logo />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button size="sm" variant="ghost" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-8 lg:py-20">
        <Index n={0}>{org.name}</Index>
        <h1 className="reveal font-display mt-4 max-w-4xl text-[clamp(2.4rem,6vw,5.2rem)] leading-[0.92]">
          <span>{trial ? "Your free trial has ended." : "Your subscription is paused."}</span>
        </h1>
        <div className="mt-6 flex max-w-2xl items-start gap-3 text-ink-2">
          <Lock size={16} className="mt-1 shrink-0 text-accent-ink" />
          <p className="text-[1.05rem] leading-relaxed">
            {subscription.reason} Every lead, booking and payment record in {org.name} is kept safe. {user.isOwner ? "Choose a plan with the Estiq team" : "Ask your workspace admin to choose a plan with the Estiq team"} and the workspace reopens at once.
          </p>
        </div>

        <div className="mt-14 grid gap-px border border-line bg-line md:grid-cols-3">
          {PLAN_KEYS.map((k, i) => {
            const p = PLANS[k];
            const current = k === org.plan;
            return (
              <div key={k} className={cx("flex flex-col p-6", current ? "bg-surface-2" : "bg-surface")}>
                <div className="flex items-center justify-between">
                  <Label>({String(i + 1).padStart(2, "0")}) Plan</Label>
                  {current && <Label className="text-accent-ink">{trial ? "You trialled this" : "Current"}</Label>}
                </div>
                <p className="font-display mt-6 text-3xl">{p.name}</p>
                <p className="mt-1 text-sm text-ink-3">{p.tagline}</p>
                <p className="font-display tabular mt-8 text-4xl">
                  {money(p.price)}
                  <span className="ml-1 font-sans text-sm font-normal text-ink-3">/ month</span>
                </p>
                <ul className="mt-6 space-y-2 border-t border-line pt-5 text-sm text-ink-2">
                  <li>{p.users ? `Up to ${p.users} users` : "Unlimited users"}</li>
                  <li>{p.projects ? `Up to ${p.projects} projects` : "Unlimited projects"}</li>
                  <li>{p.features.includes("reports") ? "Reports & analytics" : "Core CRM, inventory & bookings"}</li>
                  {p.features.includes("whatsapp") && <li>WhatsApp inbox, custom roles</li>}
                </ul>
              </div>
            );
          })}
        </div>
        <p className="label mt-6 text-ink-3">Plans are activated by Estiq · {TRIAL_DAYS}-day free trial on every new workspace</p>
      </main>
    </div>
  );
}
