"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, Check, Phone, Plus, RotateCcw } from "lucide-react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { date, dateTime, time, toLocalInput } from "@/lib/format";
import { FOLLOW_UP_TYPES, leadStatus } from "@/lib/realestate";
import { Badge, Button, Checkbox, Empty, ErrorState, Field, FormGrid, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea, cx, useInitial, useUrlFlag } from "@/components/ui";
import { FollowUpForm, iso } from "@/components/forms";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

const INV = ["/follow-ups", "/dashboard", "/badges", "/leads"];

function CompleteModal({ item, onClose }) {
  const toast = useToast();
  const [next, setNext] = useState(true);
  const done = useAction((body) => api.patch(`/follow-ups/${item.id}`, body), {
    invalidate: INV,
    onSuccess: () => {
      toast("Follow-up done");
      onClose();
    },
  });
  const later = useInitial(() => {
    const d = new Date(Date.now() + 2 * 86400e3);
    d.setHours(11, 0, 0, 0);
    return d;
  });
  return (
    <Modal open={Boolean(item)} onClose={onClose} title={`Done: ${item?.leadName ?? item?.customerName ?? ""}`} width={500}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const v = formValues(e.currentTarget);
          done.mutate({ status: "done", outcome: v.outcome, next: next ? { type: v.nextType, dueAt: iso(v.nextAt) } : undefined });
        }}
      >
        <Field label="Outcome">
          <Textarea name="outcome" placeholder="Interested, wants to visit on Sunday…" autoFocus />
        </Field>
        <Checkbox checked={next} onChange={(e) => setNext(e.target.checked)} label="Schedule the next follow-up" />
        {next && (
          <FormGrid>
            <Field label="Type">
              <Select name="nextType" defaultValue="call">
                {FOLLOW_UP_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="When">
              <Input name="nextAt" type="datetime-local" defaultValue={toLocalInput(later)} required />
            </Field>
          </FormGrid>
        )}
        <div className="-mx-5 -mb-5 flex justify-end gap-2 border-t border-line px-5 py-3.5">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={done.isPending}>
            Mark done
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function FollowUpsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const toast = useToast();
  const [bucket, setBucket] = useState("today");
  const [mine, setMine] = useState(false);
  const [creating, setCreating] = useUrlFlag(params, router, "new", "/follow-ups");
  const [completing, setCompleting] = useState(null);
  const tz = useInitial(() => new Date().getTimezoneOffset());
  const { data, error, refetch, isLoading } = useApi(`/follow-ups?bucket=${bucket}&tz=${tz}${mine ? "&mine=1" : ""}`, { placeholderData: (p) => p });
  const canEdit = session.can("followups", "manage");

  const reschedule = useAction(({ id, dueAt }) => api.patch(`/follow-ups/${id}`, { dueAt }), { invalidate: INV, onSuccess: () => toast("Moved to tomorrow") });
  const reopen = useAction((id) => api.patch(`/follow-ups/${id}`, { status: "pending" }), { invalidate: INV });

  const tomorrowSame = (d) => {
    const t = new Date(d);
    const now = new Date();
    t.setFullYear(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return t.toISOString();
  };

  return (
    <>
      <PageHeader
        index={2}
        section="Sales"
        title="Follow-ups"
        description="Calls, WhatsApps and meetings owed to every buyer. Clear today's list, then the overdue."
        actions={
          canEdit && (
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
              New follow-up
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs
          value={bucket}
          onChange={setBucket}
          className="flex-1"
          items={[
            { value: "overdue", label: "Overdue", count: data?.counts.overdue },
            { value: "today", label: "Today", count: data?.counts.today },
            { value: "upcoming", label: "Upcoming", count: data?.counts.upcoming },
            { value: "done", label: "Done" },
          ]}
        />
        {session.scope !== "own" && <Checkbox checked={mine} onChange={(e) => setMine(e.target.checked)} label="Only mine" className="pb-2" />}
      </div>

      <div className="mt-4 border border-line bg-surface">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data && data.rows.length === 0 && (
          <Empty icon={CalendarClock} title={bucket === "overdue" ? "Nothing overdue" : bucket === "today" ? "Nothing due today" : bucket === "done" ? "Nothing completed yet" : "Nothing upcoming"} body={bucket === "today" ? "A clear desk. Check upcoming or add one." : undefined} />
        )}
        {data && data.rows.length > 0 && (
          <ul>
            {data.rows.map((f) => {
              const who = f.leadName ?? f.customerName;
              const phone = f.leadPhone ?? f.customerPhone;
              const href = f.leadId ? `/leads/${f.leadId}` : `/customers/${f.customerId}`;
              return (
                <li key={f.id} className="grid grid-cols-[auto_1fr] items-center gap-4 border-b border-line px-4 py-3.5 last:border-b-0 md:grid-cols-[auto_1fr_auto_auto]">
                  {f.status === "pending" && canEdit ? (
                    <button onClick={() => setCompleting(f)} aria-label={`Complete follow-up with ${who}`} className="flex h-6 w-6 items-center justify-center border border-line-strong text-transparent transition-colors hover:border-accent hover:text-accent-ink">
                      <Check size={13} />
                    </button>
                  ) : (
                    <span className={cx("flex h-6 w-6 items-center justify-center border", f.status === "done" ? "border-good/40 bg-good-bg text-good" : "border-line")}>{f.status === "done" && <Check size={13} />}</span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={href} className="font-medium hover:text-accent-ink">
                        {who}
                      </Link>
                      <span className="label text-ink-3">{f.type}</span>
                      {f.leadStatus && <Badge tone={leadStatus(f.leadStatus).tone}>{leadStatus(f.leadStatus).label}</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-sm text-ink-3">
                      {f.notes ?? "Follow up"}
                      {f.outcome && <span className="text-ink-2"> → {f.outcome}</span>}
                    </p>
                  </div>
                  <div className="col-start-2 flex items-center gap-3 md:col-start-auto">
                    <span className={cx("font-mono text-xs", bucket === "overdue" ? "text-bad" : "text-ink-2")}>
                      {bucket === "today" ? time(f.dueAt) : bucket === "done" ? dateTime(f.completedAt) : dateTime(f.dueAt)}
                    </span>
                    {session.scope !== "own" && <span className="hidden text-xs text-ink-3 lg:inline">{f.assignee}</span>}
                  </div>
                  <div className="col-start-2 flex gap-1.5 md:col-start-auto">
                    {phone && (
                      <a href={`tel:${phone.replace(/\s/g, "")}`}>
                        <Button size="sm" icon={Phone}>
                          Call
                        </Button>
                      </a>
                    )}
                    {canEdit && f.status === "pending" && bucket !== "upcoming" && (
                      <Button size="sm" variant="ghost" onClick={() => reschedule.mutate({ id: f.id, dueAt: tomorrowSame(f.dueAt) })}>
                        Tomorrow
                      </Button>
                    )}
                    {canEdit && f.status === "done" && (
                      <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => reopen.mutate(f.id)}>
                        Reopen
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {data && bucket === "upcoming" && data.rows.length > 0 && <p className="label mt-3 text-ink-3">Through {date(data.rows[data.rows.length - 1].dueAt)}</p>}

      <FollowUpForm open={creating} onClose={() => setCreating(false)} />
      {completing && <CompleteModal item={completing} onClose={() => setCompleting(null)} />}
    </>
  );
}
