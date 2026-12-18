"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CalendarClock, IndianRupee, Pencil, Phone, Trash2 } from "lucide-react";
import { api, useAction, useApi } from "@/lib/api";
import { date, dateTime, moneyShort } from "@/lib/format";
import { BOOKING_STATUSES, label, leadStatus, tone } from "@/lib/realestate";
import { Badge, Button, Confirm, Empty, ErrorState, Label, Loading, Panel, Stat, Stats } from "@/components/ui";
import { CustomerForm, FollowUpForm } from "@/components/forms";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

export default function CustomerPage() {
  const { id } = useParams();
  const router = useRouter();
  const session = useSession();
  const toast = useToast();
  const { data: c, error, refetch, isLoading } = useApi(`/customers/${id}`);
  const [modal, setModal] = useState(null);
  const remove = useAction(() => api.del(`/customers/${id}`), {
    invalidate: ["/customers"],
    onSuccess: () => (toast("Customer deleted"), router.replace("/customers")),
    onError: (e) => toast(e.message, "bad"),
  });
  const cur = session.currency;
  const canEdit = session.can("customers", "manage");

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  const live = c.bookings.filter((b) => b.status !== "cancelled");
  const value = live.reduce((s, b) => s + b.agreementValue, 0);
  const paid = live.reduce((s, b) => s + b.paid, 0);

  return (
    <>
      <Link href="/customers" className="label mb-5 inline-flex items-center gap-1.5 text-ink-3 hover:text-ink">
        <ArrowLeft size={13} /> Customers
      </Link>
      <header className="mb-6 flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Label>Customer</Label>
          <h1 className="reveal font-display mt-3 text-[clamp(2rem,4vw,3.4rem)] leading-[0.95]">
            <span>{c.name}</span>
          </h1>
          <p className="mt-2 text-sm text-ink-3">{[c.phone, c.email, c.city].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.phone && (
            <a href={`tel:${c.phone.replace(/\s/g, "")}`}>
              <Button icon={Phone}>Call</Button>
            </a>
          )}
          {session.can("followups", "manage") && (
            <Button icon={CalendarClock} onClick={() => setModal("followup")}>
              Follow-up
            </Button>
          )}
          {canEdit && (
            <Button icon={Pencil} onClick={() => setModal("edit")}>
              Edit
            </Button>
          )}
          {session.can("bookings", "manage") && (
            <Link href={`/bookings?new=1&customer=${c.id}`}>
              <Button variant="primary" icon={IndianRupee}>
                New booking
              </Button>
            </Link>
          )}
        </div>
      </header>

      <Stats className="mb-6">
        <Stat label="Units booked" value={live.length} />
        <Stat label="Agreement value" value={moneyShort(value, cur)} />
        <Stat label="Paid" value={moneyShort(paid, cur)} sub={value ? `${Math.round((paid / value) * 100)}% of value` : undefined} />
        <Stat label="Balance" value={moneyShort(Math.max(0, value - paid), cur)} />
      </Stats>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Panel index={1} title="Bookings" flush>
            {c.bookings.length === 0 ? (
              <Empty icon={IndianRupee} title="No bookings yet" />
            ) : (
              <ul>
                {c.bookings.map((b) => {
                  const pct = b.agreementValue ? Math.min(100, (b.paid / b.agreementValue) * 100) : 0;
                  return (
                    <li key={b.id} className="border-b border-line last:border-b-0">
                      <Link href={`/bookings/${b.id}`} className="block px-4 py-4 hover:bg-surface-2">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-medium">
                              {b.project} · {b.tower ? `${b.tower}-` : ""}
                              {b.unitNo}
                            </p>
                            <p className="text-xs text-ink-3">
                              {b.bookingNo} · {b.configuration} · booked {date(b.bookingDate)}
                            </p>
                          </div>
                          <Badge tone={tone(BOOKING_STATUSES, b.status)}>{label(BOOKING_STATUSES, b.status)}</Badge>
                        </div>
                        <div className="mt-3 flex items-center gap-3">
                          <div className="h-1.5 flex-1 bg-surface-2">
                            <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="shrink-0 font-mono text-xs text-ink-2">
                            {moneyShort(b.paid, cur)} / {moneyShort(b.agreementValue, cur)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel index={2} title="History" flush>
            {c.activities.length === 0 ? (
              <p className="px-4 py-6 text-sm text-ink-3">Nothing logged yet.</p>
            ) : (
              <ol>
                {c.activities.map((a) => (
                  <li key={a.id} className="grid grid-cols-[96px_1fr] gap-4 border-b border-line px-4 py-3 last:border-b-0">
                    <span className="label pt-0.5 text-ink-3">{a.kind}</span>
                    <div>
                      <p className="text-sm">{a.message}</p>
                      <p className="mt-1 text-xs text-ink-3">
                        {a.user ?? "System"} · {dateTime(a.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel index={3} title="Profile">
            {[
              ["PAN", c.pan],
              ["Occupation", c.occupation],
              ["Address", c.address],
              ["Manager", c.owner],
              ["Customer since", date(c.createdAt)],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[110px_1fr] gap-3 border-b border-line py-2.5 text-sm last:border-b-0">
                <Label className="pt-0.5">{k}</Label>
                <span className="break-words">{v || <span className="text-ink-3">—</span>}</span>
              </div>
            ))}
            {c.notes && <p className="mt-3 whitespace-pre-wrap border-t border-line pt-3 text-sm text-ink-2">{c.notes}</p>}
          </Panel>
          {c.leads.length > 0 && (
            <Panel index={4} title="From leads" flush>
              {c.leads.map((l) => (
                <Link key={l.id} href={`/leads/${l.id}`} className="flex items-center justify-between border-b border-line px-4 py-3 text-sm last:border-b-0 hover:bg-surface-2">
                  <span>{l.source ?? "Lead"}</span>
                  <Badge tone={leadStatus(l.status).tone}>{leadStatus(l.status).label}</Badge>
                </Link>
              ))}
            </Panel>
          )}
          {canEdit && c.bookings.length === 0 && (
            <button onClick={() => setModal("delete")} className="label inline-flex items-center gap-1.5 text-ink-3 hover:text-bad">
              <Trash2 size={12} /> Delete customer
            </button>
          )}
        </div>
      </div>

      <CustomerForm open={modal === "edit"} onClose={() => setModal(null)} customer={c} />
      <FollowUpForm open={modal === "followup"} onClose={() => setModal(null)} customer={c} />
      <Confirm open={modal === "delete"} onClose={() => setModal(null)} onConfirm={() => remove.mutate()} loading={remove.isPending} danger title="Delete this customer?" body="Their follow-ups and history go with them." confirmLabel="Delete" />
    </>
  );
}
