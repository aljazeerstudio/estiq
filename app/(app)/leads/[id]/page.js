"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CalendarClock, Check, IndianRupee, MapPin, MessageCircle, Pencil, Phone, Trash2, X } from "lucide-react";
import { api, useAction, useApi } from "@/lib/api";
import { date, dateTime, money, relative } from "@/lib/format";
import { LEAD_STATUSES, VISIT_STATUSES, label, leadStatus, tone } from "@/lib/realestate";
import { Badge, Button, Confirm, Empty, ErrorState, Field, Label, Loading, Modal, Panel, Tabs, Textarea, cx, useUrlFlag } from "@/components/ui";
import { FollowUpForm, LeadForm, VisitForm } from "@/components/forms";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

const STEPS = ["new", "contacted", "qualified", "visit_scheduled", "visited", "negotiation", "won"];
const KIND_LABEL = { created: "Created", status: "Status", note: "Note", followup: "Follow-up", visit: "Site visit", booking: "Booking", whatsapp: "WhatsApp", assigned: "Assigned", converted: "Customer", payment: "Payment" };

function Stepper({ status }) {
  const lost = status === "lost";
  const at = STEPS.indexOf(status);
  return (
    <ol className="grid grid-cols-7 gap-px border border-line bg-line">
      {STEPS.map((s, i) => {
        const done = !lost && i <= at;
        return (
          <li key={s} className={cx("px-2 py-2.5", done && i === at ? "bg-accent-soft" : "bg-surface")}>
            <div className={cx("mb-2 h-[2px]", done ? "bg-accent" : "bg-line")} />
            <p className={cx("label truncate", done ? "text-ink" : "text-ink-3")}>{leadStatus(s).label}</p>
          </li>
        );
      })}
    </ol>
  );
}

function Detail({ k, children }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3 border-b border-line py-2.5 text-sm last:border-b-0">
      <Label className="pt-0.5">{k}</Label>
      <span className="min-w-0 break-words">{children || <span className="text-ink-3">—</span>}</span>
    </div>
  );
}

export default function LeadPage() {
  const { id } = useParams();
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const toast = useToast();
  const { data: lead, error, refetch, isLoading } = useApi(`/leads/${id}`);
  const [tab, setTab] = useState("timeline");
  const [lostFlag, setLostFlag] = useUrlFlag(params, router, "lost", `/leads/${id}`);
  const [modalState, setModalState] = useState(null);
  const modal = lostFlag ? "lost" : modalState;
  const setModal = (m) => {
    setLostFlag(false);
    setModalState(m);
  };
  const [note, setNote] = useState("");
  const [lostReason, setLostReason] = useState("");
  const canEdit = session.can("leads", "manage");
  const cur = session.currency;
  const inv = { invalidate: [`/leads`, "/dashboard", "/badges", "/follow-ups", "/visits", "/customers"] };

  const update = useAction((body) => api.patch(`/leads/${id}`, body), { ...inv, onSuccess: () => toast("Lead updated"), onError: (e) => toast(e.message, "bad") });
  const addNote = useAction((body) => api.post(`/leads/${id}/notes`, body), { ...inv, onSuccess: () => setNote("") });
  const remove = useAction(() => api.del(`/leads/${id}`), { ...inv, onSuccess: () => (toast("Lead deleted"), router.replace("/leads")) });
  const convert = useAction(() => api.post(`/leads/${id}/convert`), { ...inv, onSuccess: (r) => router.push(`/bookings?new=1&customer=${r.customerId}&lead=${id}`) });
  const completeFu = useAction((fid) => api.patch(`/follow-ups/${fid}`, { status: "done" }), inv);
  const visitStatus = useAction(({ vid, status }) => api.patch(`/visits/${vid}`, { status }), inv);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  const st = leadStatus(lead.status);
  const pendingFus = lead.followUps.filter((f) => f.status === "pending");
  const wa = lead.phone?.replace(/[^\d]/g, "");

  return (
    <>
      <Link href="/leads" className="label mb-5 inline-flex items-center gap-1.5 text-ink-3 hover:text-ink">
        <ArrowLeft size={13} /> Leads
      </Link>

      <header className="mb-6 flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            <Badge tone={lead.temperature === "hot" ? "bad" : lead.temperature === "warm" ? "warn" : "neutral"}>{lead.temperature}</Badge>
            {lead.source && <Badge dot={false}>{lead.source}</Badge>}
          </div>
          <h1 className="reveal font-display mt-4 text-[clamp(2rem,4vw,3.4rem)] leading-[0.95]">
            <span>{lead.name}</span>
          </h1>
          <p className="mt-2 text-sm text-ink-3">
            {[lead.phone, lead.email].filter(Boolean).join(" · ")} · added {relative(lead.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {lead.phone && (
            <a href={`tel:${lead.phone.replace(/\s/g, "")}`}>
              <Button icon={Phone}>Call</Button>
            </a>
          )}
          {lead.phone && session.can("whatsapp") && (
            <Link href={`/whatsapp?lead=${lead.id}`}>
              <Button icon={MessageCircle}>WhatsApp</Button>
            </Link>
          )}
          {canEdit && (
            <>
              <Button icon={CalendarClock} onClick={() => setModal("followup")}>
                Follow-up
              </Button>
              <Button icon={MapPin} onClick={() => setModal("visit")}>
                Site visit
              </Button>
              {session.can("bookings", "manage") && lead.status !== "won" && (
                <Button variant="primary" icon={IndianRupee} loading={convert.isPending} onClick={() => convert.mutate()}>
                  Book a unit
                </Button>
              )}
            </>
          )}
        </div>
      </header>

      <Stepper status={lead.status} />
      {lead.status === "lost" && (
        <p className="mt-3 border border-bad/30 bg-bad-bg px-3 py-2 text-sm text-bad">
          Lost{lead.lostReason ? `: ${lead.lostReason}` : ""}.{" "}
          {canEdit && (
            <button className="underline" onClick={() => update.mutate({ status: "contacted" })}>
              Reopen
            </button>
          )}
        </p>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[380px_1fr]">
        <div className="space-y-6">
          <Panel
            index={1}
            title="Details"
            action={
              canEdit && (
                <button onClick={() => setModal("edit")} className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                  <Pencil size={11} /> Edit
                </button>
              )
            }
          >
            <Detail k="Project">{lead.project}</Detail>
            <Detail k="Configuration">{lead.configuration}</Detail>
            <Detail k="Budget">{lead.budgetMin || lead.budgetMax ? `${money(lead.budgetMin ?? 0, cur)} to ${money(lead.budgetMax ?? 0, cur)}` : null}</Detail>
            <Detail k="Location">{lead.preferredLocation}</Detail>
            <Detail k="Assigned to">{lead.assignee}</Detail>
            <Detail k="Last contact">{lead.lastContactedAt ? relative(lead.lastContactedAt) : null}</Detail>
            <Detail k="Customer">{lead.customerId ? <Link className="text-accent-ink hover:underline" href={`/customers/${lead.customerId}`}>{lead.customer}</Link> : null}</Detail>
            {lead.notes && <p className="mt-3 whitespace-pre-wrap border-t border-line pt-3 text-sm text-ink-2">{lead.notes}</p>}
          </Panel>

          {canEdit && (
            <Panel index={2} title="Move stage">
              <div className="flex flex-wrap gap-1.5">
                {LEAD_STATUSES.filter((s) => s.key !== lead.status).map((s) => (
                  <button
                    key={s.key}
                    onClick={() => (s.key === "lost" ? setModal("lost") : update.mutate({ status: s.key }))}
                    className={cx("border px-2.5 py-1.5 text-xs transition-colors", s.key === "lost" ? "border-bad/30 text-bad hover:bg-bad-bg" : "border-line hover:border-ink-3")}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <button onClick={() => setModal("delete")} className="label mt-5 inline-flex items-center gap-1.5 text-ink-3 hover:text-bad">
                <Trash2 size={12} /> Delete lead
              </button>
            </Panel>
          )}
        </div>

        <div>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: "timeline", label: "Timeline", count: lead.activities.length },
              { value: "followups", label: "Follow-ups", count: pendingFus.length },
              { value: "visits", label: "Site visits", count: lead.visits.length },
            ]}
          />
          <div className="border-x border-b border-line bg-surface">
            {tab === "timeline" && (
              <>
                {canEdit && (
                  <form
                    className="flex gap-2 border-b border-line p-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (note.trim()) addNote.mutate({ note });
                    }}
                  >
                    <Textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note: what did they say?" className="min-h-10" />
                    <Button type="submit" variant="primary" loading={addNote.isPending} disabled={!note.trim()}>
                      Add
                    </Button>
                  </form>
                )}
                <ol className="relative px-4 py-2">
                  {lead.activities.map((a) => (
                    <li key={a.id} className="grid grid-cols-[96px_1fr] gap-4 border-b border-line py-3 last:border-b-0">
                      <span className="label pt-0.5 text-ink-3">{KIND_LABEL[a.kind] ?? a.kind}</span>
                      <div>
                        <p className={cx("text-sm", a.kind === "note" && "whitespace-pre-wrap")}>{a.message}</p>
                        <p className="mt-1 text-xs text-ink-3">
                          {a.user ?? "System"} · {dateTime(a.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            )}

            {tab === "followups" &&
              (lead.followUps.length === 0 ? (
                <Empty icon={CalendarClock} title="No follow-ups" action={canEdit && <Button onClick={() => setModal("followup")}>Schedule one</Button>} />
              ) : (
                <ul>
                  {lead.followUps.map((f) => (
                    <li key={f.id} className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-b-0">
                      <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center border", f.status === "done" ? "border-good/40 bg-good-bg text-good" : "border-line-strong")}>
                        {f.status === "done" && <Check size={13} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={cx("text-sm", f.status === "done" && "text-ink-3 line-through")}>
                          <span className="label mr-2 text-ink-3">{f.type}</span>
                          {f.notes ?? "Follow up"}
                        </p>
                        {f.outcome && <p className="mt-0.5 text-xs text-ink-2">→ {f.outcome}</p>}
                      </div>
                      <span className={cx("font-mono text-xs", f.status === "pending" && new Date(f.dueAt) < new Date() ? "text-bad" : "text-ink-3")}>{dateTime(f.dueAt)}</span>
                      {f.status === "pending" && canEdit && (
                        <Button size="sm" onClick={() => completeFu.mutate(f.id)}>
                          Done
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ))}

            {tab === "visits" &&
              (lead.visits.length === 0 ? (
                <Empty icon={MapPin} title="No site visits yet" action={canEdit && <Button onClick={() => setModal("visit")}>Schedule a visit</Button>} />
              ) : (
                <ul>
                  {lead.visits.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center gap-4 border-b border-line px-4 py-3 last:border-b-0">
                      <div className="w-28 shrink-0">
                        <p className="font-mono text-xs">{date(v.scheduledAt, { day: "numeric", month: "short" })}</p>
                        <p className="font-mono text-xs text-ink-3">{new Date(v.scheduledAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">{v.project ?? "Project not set"}</p>
                        <p className="text-xs text-ink-3">
                          {v.assignee ?? "Unassigned"}
                          {v.pickup ? " · pickup" : ""}
                          {v.feedback ? ` · “${v.feedback}”` : ""}
                        </p>
                      </div>
                      <Badge tone={tone(VISIT_STATUSES, v.status)}>{label(VISIT_STATUSES, v.status)}</Badge>
                      {v.status === "scheduled" && canEdit && (
                        <div className="flex gap-1.5">
                          <Button size="sm" onClick={() => visitStatus.mutate({ vid: v.id, status: "completed" })}>
                            Completed
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => visitStatus.mutate({ vid: v.id, status: "no_show" })}>
                            No show
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ))}
          </div>
        </div>
      </div>

      <LeadForm open={modal === "edit"} onClose={() => setModal(null)} lead={lead} />
      <FollowUpForm open={modal === "followup"} onClose={() => setModal(null)} lead={lead} />
      <VisitForm open={modal === "visit"} onClose={() => setModal(null)} lead={lead} />
      <Modal
        open={modal === "lost"}
        onClose={() => setModal(null)}
        title="Mark as lost"
        width={460}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={X}
              loading={update.isPending}
              disabled={!lostReason.trim()}
              onClick={() => update.mutate({ status: "lost", lostReason }, { onSuccess: () => setModal(null) })}
            >
              Mark lost
            </Button>
          </>
        }
      >
        <Field label="Why was it lost?">
          <Textarea value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder="Budget mismatch, bought elsewhere…" autoFocus />
        </Field>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {["Budget mismatch", "Bought elsewhere", "Location not preferred", "Loan not approved", "Not responding"].map((r) => (
            <button key={r} type="button" onClick={() => setLostReason(r)} className="border border-line px-2 py-1 text-xs hover:border-ink-3">
              {r}
            </button>
          ))}
        </div>
      </Modal>
      <Confirm
        open={modal === "delete"}
        onClose={() => setModal(null)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        danger
        title="Delete this lead?"
        body="Its follow-ups, site visits, WhatsApp messages and timeline go with it. Bookings stay."
        confirmLabel="Delete"
      />
    </>
  );
}
