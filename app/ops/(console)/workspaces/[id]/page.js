"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BellRing, CalendarPlus, KeyRound, Pencil, Zap } from "lucide-react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { date, dateTime, money, relative } from "@/lib/format";
import { PLANS, PLAN_KEYS, SUBSCRIPTION_STATUSES } from "@/lib/plans";
import { Badge, Button, Confirm, Credentials, ErrorState, Field, FormGrid, Input, Loading, Modal, Panel, Select, Stat, Stats, cx } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { useToast } from "@/components/toast";
import { ActivateModal, ExtendTrialModal, FollowUpLog, StandingBadge } from "../../ops-ui";
import { useOps } from "../../shell";

function Usage({ label, used, limit }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="tabular">
          {used}
          <span className="text-ink-3"> / {limit ?? "∞"}</span>
        </span>
      </div>
      <div className="mt-1.5 h-1 bg-surface-2">
        <div className={cx("h-full", pct >= 100 ? "bg-bad" : "bg-accent")} style={{ width: limit ? `${pct}%` : "4%" }} />
      </div>
    </div>
  );
}

function EditModal({ w, onClose }) {
  const toast = useToast();
  const save = useAction((body) => api.patch(`/ops/workspaces/${w.id}`, body), { invalidate: ["/ops"], onSuccess: () => (toast("Saved"), onClose()) });
  return (
    <FormModal open onClose={onClose} title={`Edit ${w.name}`} width={640} pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
      <FormGrid>
        <Field label="Company name">
          <Input name="name" defaultValue={w.name} required />
        </Field>
        <Field label="City">
          <Input name="city" defaultValue={w.city ?? ""} />
        </Field>
        <Field label="Phone">
          <Input name="phone" defaultValue={w.phone ?? ""} />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={w.email ?? ""} />
        </Field>
        <Field label="Plan" hint="Changes features and limits at once">
          <Select name="plan" defaultValue={w.plan}>
            {PLAN_KEYS.map((k) => (
              <option key={k} value={k}>
                {PLANS[k].name} · {money(PLANS[k].price)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Subscription">
          <Select name="subscriptionStatus" defaultValue={w.subscriptionStatus}>
            {SUBSCRIPTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace("_", " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Renews on / trial ends on">
          <Input name="renewsOn" type="date" defaultValue={w.renewsOn ?? ""} />
        </Field>
      </FormGrid>
    </FormModal>
  );
}

export default function WorkspaceDetail() {
  const { id } = useParams();
  const admin = useOps();
  const toast = useToast();
  const { data: w, error, refetch, isLoading } = useApi(`/ops/workspaces/${id}`);
  const [modal, setModal] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const isAdmin = admin.role === "admin";

  const setStatus = useAction((status) => api.patch(`/ops/workspaces/${id}`, { status }), {
    invalidate: ["/ops"],
    onSuccess: () => (toast("Updated"), setModal(null)),
    onError: (e) => toast(e.message, "bad"),
  });
  const resetOwner = useAction(() => api.post(`/ops/workspaces/${id}/reset-owner`), {
    invalidate: ["/ops"],
    onSuccess: (r) => (setModal(null), setCredentials(r.credentials)),
    onError: (e) => toast(e.message, "bad"),
  });

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  const trial = w.subscriptionStatus === "trial";

  return (
    <>
      <Link href="/ops/workspaces" className="label mb-5 inline-flex items-center gap-1.5 text-ink-3 hover:text-ink">
        <ArrowLeft size={13} /> Workspaces
      </Link>
      <header className="mb-6 flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StandingBadge standing={w.standing} />
            <Badge dot={false}>{w.planName}</Badge>
          </div>
          <h1 className="reveal font-display mt-4 text-[clamp(2rem,4vw,3.4rem)] leading-[0.95]">
            <span>{w.name}</span>
          </h1>
          <p className="mt-2 text-sm text-ink-3">
            {[w.city, w.phone, w.email].filter(Boolean).join(" · ")} · created {date(w.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={BellRing} onClick={() => setModal("followup")}>
            Log follow-up
          </Button>
          {trial && (
            <Button icon={CalendarPlus} onClick={() => setModal("extend")}>
              Extend trial
            </Button>
          )}
          <Button icon={Pencil} onClick={() => setModal("edit")}>
            Edit
          </Button>
          <Button variant="primary" icon={Zap} onClick={() => setModal("activate")}>
            {w.subscriptionStatus === "active" ? "Renew / change plan" : "Activate plan"}
          </Button>
        </div>
      </header>

      {w.standing.key === "trial_ended" && (
        <div className="mb-6 border border-bad/30 bg-bad-bg px-4 py-3 text-sm text-bad">
          The {PLANS[w.plan].name} trial ended on {date(w.renewsOn)}. The workspace is suspended: its users see a &ldquo;subscribe to continue&rdquo; screen. Activate a plan to reopen it, or extend the trial.
        </div>
      )}

      <Stats className="mb-6">
        <Stat label="Plan" value={w.planName} sub={`${money(w.price)} / month`} />
        <Stat label={trial ? "Trial ends" : "Renews"} value={w.renewsOn ? date(w.renewsOn, { day: "numeric", month: "short" }) : "—"} sub={w.standing.daysLeft !== null && w.standing.daysLeft !== undefined ? `${w.standing.daysLeft} days left` : undefined} />
        <Stat label="Leads" value={w.usage.leads} sub={`${w.usage.bookings} bookings`} />
        <Stat label="Admin last seen" value={w.owner?.lastLoginAt ? relative(w.owner.lastLoginAt) : "Never"} />
      </Stats>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Panel index={1} title="Follow-up history" flush action={<button onClick={() => setModal("followup")} className="label text-ink-3 hover:text-ink">+ Log</button>}>
          {w.history.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-3">No follow-ups yet.</p>
          ) : (
            <ol>
              {w.history.map((h) => (
                <li key={h.id} className="grid grid-cols-[90px_1fr] gap-4 border-b border-line px-4 py-3.5 last:border-b-0">
                  <span className="label pt-0.5 text-ink-3">{h.channel}</span>
                  <div>
                    <p className="text-sm">{h.note}</p>
                    <p className="mt-1 text-xs text-ink-3">
                      {h.by ?? "System"} · {dateTime(h.createdAt)}
                      {h.nextAt && <span className="text-accent-ink"> · next {dateTime(h.nextAt)}</span>}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel index={2} title="Usage vs plan">
            <div className="space-y-4">
              <Usage label="Active users" used={w.usage.users} limit={w.limits.users} />
              <Usage label="Projects" used={w.usage.projects} limit={w.limits.projects} />
            </div>
          </Panel>
          <Panel index={3} title="Client admin">
            {w.owner ? (
              <>
                <p className="font-medium">{w.owner.name}</p>
                <p className="text-sm text-ink-3">{w.owner.email}</p>
                {w.owner.phone && <p className="text-sm text-ink-3">{w.owner.phone}</p>}
                {isAdmin && (
                  <Button size="sm" icon={KeyRound} className="mt-4" onClick={() => setModal("reset")}>
                    Reset admin password
                  </Button>
                )}
              </>
            ) : (
              <p className="text-sm text-ink-3">No owner account.</p>
            )}
          </Panel>
          <Panel index={4} title={`Team · ${w.team.length}`} flush>
            {w.team.map((u) => (
              <div key={u.id} className={cx("flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-sm last:border-b-0", !u.isActive && "opacity-50")}>
                <div className="min-w-0">
                  <p className="truncate">{u.name}</p>
                  <p className="truncate text-xs text-ink-3">{u.designation ?? u.email}</p>
                </div>
                <span className="shrink-0 text-xs text-ink-3">{u.isOwner ? "Owner" : u.lastLoginAt ? relative(u.lastLoginAt) : "—"}</span>
              </div>
            ))}
          </Panel>
          {isAdmin && (
            <Panel index={5} title="Access">
              <p className="text-sm text-ink-3">{w.status === "suspended" ? "Suspended by Ops: nobody in this workspace can sign in." : "Suspending signs everyone out at once. Data is kept."}</p>
              <Button size="sm" className="mt-3" variant={w.status === "suspended" ? "primary" : "danger"} onClick={() => setModal("suspend")}>
                {w.status === "suspended" ? "Reactivate workspace" : "Suspend workspace"}
              </Button>
            </Panel>
          )}
        </div>
      </div>

      {modal === "followup" && <FollowUpLog workspace={w} onClose={() => setModal(null)} />}
      {modal === "activate" && <ActivateModal workspace={w} onClose={() => setModal(null)} />}
      {modal === "extend" && <ExtendTrialModal workspace={w} onClose={() => setModal(null)} />}
      {modal === "edit" && <EditModal w={w} onClose={() => setModal(null)} />}
      <Confirm
        open={modal === "suspend"}
        onClose={() => setModal(null)}
        onConfirm={() => setStatus.mutate(w.status === "suspended" ? "active" : "suspended")}
        loading={setStatus.isPending}
        danger={w.status !== "suspended"}
        title={w.status === "suspended" ? `Reactivate ${w.name}?` : `Suspend ${w.name}?`}
        body={w.status === "suspended" ? "Its users can sign in again (subject to their subscription)." : "Everyone in the workspace is signed out and can't sign in until you reactivate it."}
        confirmLabel={w.status === "suspended" ? "Reactivate" : "Suspend"}
      />
      <Confirm open={modal === "reset"} onClose={() => setModal(null)} onConfirm={() => resetOwner.mutate()} loading={resetOwner.isPending} title="Reset the admin's password?" body="They get a new temporary password (shown once here) and are signed out everywhere." confirmLabel="Reset password" />
      <Modal open={Boolean(credentials)} onClose={() => setCredentials(null)} title="New sign-in details" width={520} footer={<Button variant="primary" onClick={() => setCredentials(null)}>Done</Button>}>
        {credentials && <Credentials credentials={credentials} />}
      </Modal>
    </>
  );
}
