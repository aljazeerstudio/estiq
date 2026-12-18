"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { api, formValues } from "@/lib/api";
import { Button, Field, FormError, Input, Label } from "@/components/ui";

/** Email + password sign-in against `endpoint`; on success goes to `home` (or ?next=). */
export function SignInForm({ endpoint, home, passwordPage, title, subtitle }) {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const [show, setShow] = useState(false);
  const ended = params.get("ended");

  async function onSubmit(e) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await api.post(endpoint, formValues(e.currentTarget));
      const next = params.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.replace(res.mustChangePassword ? passwordPage : safeNext ?? home);
      router.refresh();
    } catch (err) {
      setError(err);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <Label>Sign in</Label>
        <h2 className="font-display mt-3 text-4xl leading-none">{title}</h2>
        {subtitle && <p className="mt-3 text-sm text-ink-3">{subtitle}</p>}
      </div>
      {ended && !error && <p className="border border-line bg-surface-2 px-3 py-2.5 text-sm text-ink-2">Your session ended. Sign in again to continue.</p>}
      <FormError error={error} />
      <Field label="Email">
        <Input name="email" type="email" autoComplete="username" required autoFocus placeholder="you@company.com" />
      </Field>
      <Field label="Password">
        <div className="relative">
          <Input name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="pr-10" />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-3 hover:text-ink">
            {show ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </Field>
      <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full justify-between">
        Continue <ArrowRight size={16} />
      </Button>
    </form>
  );
}

/** Replace a temporary password. */
export function ChangePasswordForm({ endpoint, home, forced }) {
  const router = useRouter();
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    if (v.next !== v.confirm) return setError(new Error("The new passwords don't match"));
    setPending(true);
    setError(null);
    try {
      await api.post(endpoint, { current: v.current, next: v.next });
      router.replace(home);
      router.refresh();
    } catch (err) {
      setError(err);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <Label>Security</Label>
        <h2 className="font-display mt-3 text-4xl leading-none">Choose your password</h2>
        <p className="mt-3 text-sm text-ink-3">{forced ? "You signed in with a temporary password. Replace it with one only you know." : "Use at least 8 characters with a letter and a number."}</p>
      </div>
      <FormError error={error} />
      <Field label={forced ? "Temporary password" : "Current password"}>
        <Input name="current" type="password" autoComplete="current-password" required autoFocus />
      </Field>
      <Field label="New password" hint="At least 8 characters, with a letter and a number">
        <Input name="next" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Confirm new password">
        <Input name="confirm" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
        Save password
      </Button>
    </form>
  );
}
