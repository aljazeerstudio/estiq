"use client";

import { useState } from "react";
import { api, formValues, useAction } from "@/lib/api";
import { money, toLocalInput } from "@/lib/format";
import { PLANS, PLAN_KEYS, TRIAL_DAYS } from "@/lib/plans";
import { Badge, Button, Checkbox, ChoiceCard, Credentials, Field, FormGrid, Input, Label, Modal, Select, Textarea, useInitial } from "@/components/ui";
import { FormModal, iso } from "@/components/forms";
import { useToast } from "@/components/toast";

const INV = ["/ops"];

export function StandingBadge({ standing }) {
  return <Badge tone={standing.tone}>{standing.label}</Badge>;
}

export function PlanCards({ name = "plan", value, onChange }) {
  return (
    <div className="grid gap-px border border-line bg-line sm:grid-cols-3">
      {PLAN_KEYS.map((k) => {
        const p = PLANS[k];
        return (
          <ChoiceCard key={k} name={name} value={k} checked={value === k} onChange={() => onChange(k)} title={p.name}>
            <span className="font-display tabular mt-2 block text-xl">{money(p.price)}</span>
            <span className="mt-1 block text-[0.7rem] text-ink-3">
              {p.users ? `${p.users} users` : "Unlimited users"} · {p.projects ? `${p.projects} projects` : "unlimited projects"}
            </span>
          </ChoiceCard>
        );
      })}
    </div>
  );
}

/** Create a client workspace and its admin login. */
export function NewWorkspace({ open, onClose }) {
  const [plan, setPlan] = useState("professional");
  const [billing, setBilling] = useState("trial");
  const [created, setCreated] = useState(null);
  const save = useAction((body) => api.post("/ops/workspaces", body), { invalidate: INV, onSuccess: (r) => setCreated(r.credentials) });
  const close = () => {
    setCreated(null);
    save.reset();
    onClose();
  };

  if (created) {
    return (
      <Modal open={open} onClose={close} title="Workspace created" width={540} footer={<Button variant="primary" onClick={close}>Done</Button>}>
        <p className="mb-4 text-sm text-ink-2">
          {billing === "trial" ? `The ${TRIAL_DAYS}-day free trial of ${PLANS[plan].name} starts today. You'll see it in Follow-ups when it's about to end.` : `${PLANS[plan].name} is active.`} Send these to the client admin:
        </p>
        <Credentials credentials={created} note="Shown once. The admin must choose a new password at first sign-in, then adds their own team." />
      </Modal>
    );
  }

  return (
    <FormModal
      open={open}
      onClose={close}
      title="New client workspace"
      index={2}
      width={720}
      submitLabel="Create workspace"
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ ...formValues(e.currentTarget), plan, billing });
      }}
    >
      <Label className="block">Company</Label>
      <FormGrid>
        <Field label="Company name" required>
          <Input name="company" required autoFocus placeholder="Meridian Residences" />
        </Field>
        <Field label="City">
          <Input name="city" placeholder="Bengaluru" />
        </Field>
        <Field label="Company phone">
          <Input name="phone" type="tel" />
        </Field>
        <Field label="Company email">
          <Input name="email" type="email" />
        </Field>
      </FormGrid>

      <div className="border-t border-line pt-4">
        <Label className="mb-3 block">Plan</Label>
        <PlanCards value={plan} onChange={setPlan} />
        <div className="mt-3 grid gap-px border border-line bg-line sm:grid-cols-2">
          {[
            ["trial", `${TRIAL_DAYS}-day free trial`, `Full ${PLANS[plan].name} access for ${TRIAL_DAYS} days, then held until they subscribe.`],
            ["active", "Paid subscription", "Active now; renews after the months below."],
          ].map(([k, t, b]) => (
            <ChoiceCard key={k} name="billingChoice" value={k} checked={billing === k} onChange={() => setBilling(k)} title={t} hint={b} />
          ))}
        </div>
        {billing === "active" && (
          <FormGrid className="mt-3">
            <Field label="Paid for (months)">
              <Select name="months" defaultValue="1">
                {[1, 3, 6, 12, 24].map((m) => (
                  <option key={m} value={m}>
                    {m} month{m === 1 ? "" : "s"} · {money(PLANS[plan].price * m)}
                  </option>
                ))}
              </Select>
            </Field>
          </FormGrid>
        )}
      </div>

      <div className="border-t border-line pt-4">
        <Label className="mb-3 block">Client admin (owner login)</Label>
        <FormGrid>
          <Field label="Name" required>
            <Input name="ownerName" required />
          </Field>
          <Field label="Email" required hint="Their sign-in">
            <Input name="ownerEmail" type="email" required />
          </Field>
          <Field label="Phone">
            <Input name="ownerPhone" type="tel" />
          </Field>
          <Field label="Temporary password" hint="Leave empty to generate one">
            <Input name="password" autoComplete="off" />
          </Field>
        </FormGrid>
        <Checkbox name="demo" label="Fill the workspace with sample projects, leads and bookings (for demos)" className="mt-4" />
      </div>
    </FormModal>
  );
}

export function ActivateModal({ workspace, onClose }) {
  const toast = useToast();
  const [plan, setPlan] = useState(workspace.plan);
  const [months, setMonths] = useState("1");
  const save = useAction((body) => api.post(`/ops/workspaces/${workspace.id}/activate`, body), {
    invalidate: INV,
    onSuccess: (r) => (toast(`Active until ${r.renewsOn}`), onClose()),
  });
  const renewal = workspace.subscriptionStatus === "active";
  return (
    <FormModal open onClose={onClose} title={renewal ? `Renew or change plan · ${workspace.name}` : `Activate a plan · ${workspace.name}`} width={640} submitLabel={`Activate · ${money(PLANS[plan].price * Number(months))}`} pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate({ plan, months }))}>
      <PlanCards value={plan} onChange={setPlan} />
      <Field label="Paid for">
        <Select value={months} onChange={(e) => setMonths(e.target.value)}>
          {[1, 3, 6, 12, 24].map((m) => (
            <option key={m} value={m}>
              {m} month{m === 1 ? "" : "s"}
            </option>
          ))}
        </Select>
      </Field>
      <p className="text-xs text-ink-3">{renewal ? "Extends from the current renewal date." : "Starts today; the workspace unlocks immediately."} A note is added to the follow-up history.</p>
    </FormModal>
  );
}

export function ExtendTrialModal({ workspace, onClose }) {
  const toast = useToast();
  const save = useAction((body) => api.post(`/ops/workspaces/${workspace.id}/extend-trial`, body), {
    invalidate: INV,
    onSuccess: (r) => (toast(`Trial now ends ${r.renewsOn}`), onClose()),
  });
  return (
    <FormModal open onClose={onClose} title={`Extend trial · ${workspace.name}`} width={440} submitLabel="Extend" pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
      <Field label="Extra days">
        <Select name="days" defaultValue="7">
          {[3, 7, 14, 30].map((d) => (
            <option key={d} value={d}>
              {d} days
            </option>
          ))}
        </Select>
      </Field>
    </FormModal>
  );
}

export function FollowUpLog({ workspace, onClose }) {
  const toast = useToast();
  const save = useAction((body) => api.post(`/ops/workspaces/${workspace.id}/followups`, body), {
    invalidate: INV,
    onSuccess: () => (toast("Follow-up logged"), onClose()),
  });
  const later = useInitial(() => {
    const d = new Date(Date.now() + 2 * 86400e3);
    d.setHours(11, 0, 0, 0);
    return d;
  });
  return (
    <FormModal
      open
      onClose={onClose}
      title={`Follow up · ${workspace.name}`}
      width={520}
      submitLabel="Log follow-up"
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        save.mutate({ ...v, nextAt: v.nextAt ? iso(v.nextAt) : null });
      }}
    >
      {workspace.owner && (
        <p className="text-sm text-ink-3">
          {workspace.owner.name} · {workspace.owner.phone ?? workspace.owner.email}
        </p>
      )}
      <FormGrid>
        <Field label="Channel">
          <Select name="channel" defaultValue="call">
            {["call", "whatsapp", "email", "meeting", "note"].map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Next follow-up">
          <Input name="nextAt" type="datetime-local" defaultValue={toLocalInput(later)} />
        </Field>
      </FormGrid>
      <Field label="What happened" required>
        <Textarea name="note" required placeholder="Spoke to the owner; comparing with another CRM, will decide Friday." autoFocus />
      </Field>
    </FormModal>
  );
}
