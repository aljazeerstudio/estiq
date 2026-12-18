"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Car, MapPin, Phone, Plus } from "lucide-react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { num, time } from "@/lib/format";
import { VISIT_STATUSES, label, leadStatus, tone } from "@/lib/realestate";
import { Badge, Button, Empty, ErrorState, Field, Loading, Modal, PageHeader, Select, Stat, Stats, Tabs, Textarea, cx, useUrlFlag } from "@/components/ui";
import { VisitForm } from "@/components/forms";
import { useOptions } from "@/components/pickers";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

const INV = ["/visits", "/dashboard", "/leads", "/badges"];

function dayKey(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
}
function dayLabel(d) {
  const x = new Date(d);
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86400e3);
  if (dayKey(x) === dayKey(today)) return "Today";
  if (dayKey(x) === dayKey(tomorrow)) return "Tomorrow";
  return x.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
}

function FeedbackModal({ visit, onClose }) {
  const toast = useToast();
  const save = useAction((body) => api.patch(`/visits/${visit.id}`, body), {
    invalidate: INV,
    onSuccess: () => {
      toast("Visit completed");
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={`How did ${visit.leadName}'s visit go?`} width={500}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const v = formValues(e.currentTarget);
          save.mutate({ status: "completed", interest: v.interest || null, feedback: v.feedback });
        }}
      >
        <Field label="Interest">
          <Select name="interest" defaultValue="high">
            <option value="high">High: ready to negotiate</option>
            <option value="medium">Medium: considering</option>
            <option value="low">Low: not a fit</option>
          </Select>
        </Field>
        <Field label="Feedback">
          <Textarea name="feedback" placeholder="Liked the east-facing 3 BHK on a higher floor…" autoFocus />
        </Field>
        <div className="-mx-5 -mb-5 flex justify-end gap-2 border-t border-line px-5 py-3.5">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function SiteVisitsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const { projects } = useOptions();
  const [view, setView] = useState("upcoming");
  const [project, setProject] = useState("");
  const [creating, setCreating] = useUrlFlag(params, router, "new", "/site-visits");
  const [feedback, setFeedback] = useState(null);
  const { data, error, refetch, isLoading } = useApi(`/visits?view=${view}${project ? `&project=${project}` : ""}`, { placeholderData: (p) => p });
  const canEdit = session.can("visits", "manage");
  const setStatus = useAction(({ id, status }) => api.patch(`/visits/${id}`, { status }), { invalidate: INV });

  const days = useMemo(() => {
    const groups = [];
    for (const v of data?.rows ?? []) {
      const k = dayKey(v.scheduledAt);
      const last = groups[groups.length - 1];
      if (last?.key === k) last.items.push(v);
      else groups.push({ key: k, label: dayLabel(v.scheduledAt), items: [v] });
    }
    return groups;
  }, [data]);

  const s = data?.last30 ?? {};
  const held = (s.completed ?? 0) + (s.no_show ?? 0);

  return (
    <>
      <PageHeader
        index={2}
        section="Sales"
        title="Site visits"
        description="Every walkthrough booked, hosted and followed up. Visits are where homes are sold."
        actions={
          canEdit && (
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
              Schedule visit
            </Button>
          )
        }
      />

      {data && (
        <Stats className="mb-6">
          <Stat label="Scheduled · 30 days" value={num((s.scheduled ?? 0) + (s.completed ?? 0) + (s.no_show ?? 0) + (s.cancelled ?? 0))} />
          <Stat label="Completed" value={num(s.completed ?? 0)} />
          <Stat label="No shows" value={num(s.no_show ?? 0)} tone={s.no_show ? "bad" : undefined} />
          <Stat label="Show-up rate" value={held ? `${Math.round(((s.completed ?? 0) / held) * 100)}%` : "—"} sub="of visits that were due" />
        </Stats>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs
          value={view}
          onChange={setView}
          className="flex-1"
          items={[
            { value: "upcoming", label: "Upcoming" },
            { value: "past", label: "Past" },
            { value: "completed", label: "Completed" },
            { value: "all", label: "All" },
          ]}
        />
        <Select value={project} onChange={(e) => setProject(e.target.value)} placeholder="All projects" className="mb-1 w-auto min-w-44" aria-label="Project">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-4">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data && days.length === 0 && (
          <div className="border border-line bg-surface">
            <Empty icon={MapPin} title="No visits here" body="Schedule a visit from any lead." action={canEdit && <Button icon={Plus} onClick={() => setCreating(true)}>Schedule visit</Button>} />
          </div>
        )}
        <div className="space-y-6">
          {days.map((d) => (
            <section key={d.key}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="font-display text-xl">{d.label}</h2>
                <span className="label text-ink-3">
                  {d.items.length} visit{d.items.length === 1 ? "" : "s"}
                </span>
              </div>
              <ul className="border border-line bg-surface">
                {d.items.map((v) => (
                  <li key={v.id} className="grid grid-cols-[72px_1fr] items-center gap-4 border-b border-line px-4 py-3.5 last:border-b-0 lg:grid-cols-[72px_1.2fr_1fr_auto_auto]">
                    <span className="font-mono text-sm">{time(v.scheduledAt)}</span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/leads/${v.leadId}`} className="font-medium hover:text-accent-ink">
                          {v.leadName}
                        </Link>
                        {v.pickup && (
                          <span className="label inline-flex items-center gap-1 text-accent-ink">
                            <Car size={12} /> Pickup
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-3">
                        {v.leadPhone} · {leadStatus(v.leadStatus).label}
                      </p>
                    </div>
                    <div className="col-start-2 min-w-0 text-sm lg:col-start-auto">
                      <p className="truncate">{v.project ?? "Project not set"}</p>
                      <p className="truncate text-xs text-ink-3">
                        {v.locality ?? ""}
                        {v.assignee ? ` · host ${v.assignee}` : ""}
                      </p>
                      {v.feedback && <p className="mt-1 truncate text-xs text-ink-2">“{v.feedback}”</p>}
                    </div>
                    <div className="col-start-2 lg:col-start-auto">
                      <Badge tone={tone(VISIT_STATUSES, v.status)}>{label(VISIT_STATUSES, v.status)}</Badge>
                      {v.interest && <span className={cx("label ml-2", v.interest === "high" ? "text-good" : "text-ink-3")}>{v.interest}</span>}
                    </div>
                    <div className="col-start-2 flex flex-wrap gap-1.5 lg:col-start-auto">
                      {v.leadPhone && (
                        <a href={`tel:${v.leadPhone.replace(/\s/g, "")}`}>
                          <Button size="sm" icon={Phone} aria-label="Call" />
                        </a>
                      )}
                      {canEdit && v.status === "scheduled" && (
                        <>
                          <Button size="sm" variant="primary" onClick={() => setFeedback(v)}>
                            Completed
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: v.id, status: "no_show" })}>
                            No show
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: v.id, status: "cancelled" })}>
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <VisitForm open={creating} onClose={() => setCreating(false)} />
      {feedback && <FeedbackModal visit={feedback} onClose={() => setFeedback(null)} />}
    </>
  );
}
