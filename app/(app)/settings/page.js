"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { date, money } from "@/lib/format";
import { FEATURE_LABELS, PLANS, PLAN_KEYS } from "@/lib/plans";
import { Badge, Button, Field, FormError, FormGrid, Input, Label, PageHeader, Panel, Select, cx } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

function Profile() {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const save = useAction((body) => api.patch("/auth/profile", body), { onSuccess: () => (toast("Profile saved"), router.refresh()) });
  return (
    <Panel index={1} title="Your profile">
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
        <FormError error={save.error} />
        <FormGrid>
          <Field label="Name">
            <Input name="name" defaultValue={session.user.name} required />
          </Field>
          <Field label="Email" hint="Ask your admin to change it">
            <Input value={session.user.email} disabled readOnly />
          </Field>
          <Field label="Phone">
            <Input name="phone" defaultValue={session.user.phone ?? ""} />
          </Field>
          <Field label="Designation">
            <Input name="designation" defaultValue={session.user.designation ?? ""} />
          </Field>
        </FormGrid>
        <div className="flex items-center justify-between border-t border-line pt-4">
          <div className="flex items-center gap-3">
            <Label>Theme</Label>
            <ThemeToggle withLabel />
          </div>
          <Button type="submit" variant="primary" loading={save.isPending}>
            Save profile
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function Password() {
  const toast = useToast();
  const [error, setError] = useState(null);
  const save = useAction((body) => api.post("/auth/password", body), { onSuccess: () => toast("Password changed. Other devices were signed out.") });
  return (
    <Panel index={2} title="Password">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const v = formValues(e.currentTarget);
          if (v.next !== v.confirm) return setError(new Error("The new passwords don't match"));
          setError(null);
          save.mutate({ current: v.current, next: v.next }, { onSuccess: () => e.target.reset() });
        }}
      >
        <FormError error={error ?? save.error} />
        <FormGrid cols={3}>
          <Field label="Current">
            <Input name="current" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="New">
            <Input name="next" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label="Confirm new">
            <Input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
        </FormGrid>
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending}>
            Change password
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function Workspace() {
  const session = useSession();
  const router = useRouter();
  const toast = useToast();
  const { data } = useApi("/settings");
  const save = useAction((body) => api.patch("/settings", body), { onSuccess: () => (toast("Workspace saved"), router.refresh()) });
  if (!data) return null;
  return (
    <Panel index={3} title="Company">
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
        <FormError error={save.error} />
        <FormGrid>
          <Field label="Company name">
            <Input name="name" defaultValue={data.name} required />
          </Field>
          <Field label="City">
            <Input name="city" defaultValue={data.city ?? ""} />
          </Field>
          <Field label="Phone">
            <Input name="phone" defaultValue={data.phone ?? ""} />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" defaultValue={data.email ?? ""} />
          </Field>
          <Field label="Company RERA / registration">
            <Input name="reraNumber" defaultValue={data.reraNumber ?? ""} />
          </Field>
          <Field label="Currency">
            <Select name="currency" defaultValue={data.currency}>
              {["INR", "USD", "AED", "GBP", "EUR"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!session.can("settings", "manage")}>
            Save company
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function Subscription() {
  const { subscription, org } = useSession();
  return (
    <Panel index={4} title="Plan & billing">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="font-display text-3xl">{subscription.plan.name}</p>
          <p className="mt-1 text-sm text-ink-3">
            {money(subscription.plan.price)} / month ·{" "}
            {subscription.status === "trial"
              ? `free trial, ${subscription.daysLeft} day${subscription.daysLeft === 1 ? "" : "s"} left (ends ${date(org.renewsOn)})`
              : subscription.status === "past_due"
                ? "payment overdue"
                : `renews ${date(org.renewsOn)}`}
          </p>
        </div>
        <Badge tone={subscription.status === "active" ? "good" : subscription.status === "trial" ? "accent" : "bad"}>{subscription.status.replace("_", " ")}</Badge>
      </div>
      <div className="mt-6 grid gap-px border border-line bg-line sm:grid-cols-3">
        {PLAN_KEYS.map((k) => {
          const p = PLANS[k];
          const current = k === org.plan;
          return (
            <div key={k} className={cx("p-4", current ? "bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-surface")}>
              <div className="flex items-center justify-between">
                <p className="font-medium">{p.name}</p>
                {current && <Label className="text-accent-ink">Current</Label>}
              </div>
              <p className="font-display tabular mt-2 text-2xl">{money(p.price)}</p>
              <ul className="mt-3 space-y-1 text-xs text-ink-3">
                <li>{p.users ? `${p.users} users` : "Unlimited users"}</li>
                <li>{p.projects ? `${p.projects} projects` : "Unlimited projects"}</li>
                {p.features.map((f) => (
                  <li key={f}>{FEATURE_LABELS[f]}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-ink-3">Plans are changed by the Estiq team. Contact your Estiq account manager to upgrade or renew.</p>
    </Panel>
  );
}

export default function SettingsPage() {
  const session = useSession();
  return (
    <>
      <PageHeader index={6} section="Workspace" title="Settings" description="Your profile and password, and the company's details and plan." />
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Profile />
          <Password />
        </div>
        <div className="space-y-6">
          {session.can("settings") && <Workspace />}
          <Subscription />
        </div>
      </div>
    </>
  );
}
