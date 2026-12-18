"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, Plus, Printer } from "lucide-react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { date, money, moneyShort, num, today } from "@/lib/format";
import { BOOKING_STATUSES, PAYMENT_MODES, label, tone } from "@/lib/realestate";
import { Badge, Button, Confirm, ErrorState, Field, FormGrid, Input, Label, Loading, Panel, Select, Stat, Stats, Table, Td, Th, Tr, cx } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { useSession } from "@/components/session";
import { BookingParking } from "@/components/parking";
import { useToast } from "@/components/toast";

const INV = ["/bookings", "/dashboard", "/customers", "/units", "/projects", "/reports"];

function PaymentModal({ payment, onClose }) {
  const toast = useToast();
  const save = useAction((body) => api.patch(`/bookings/payments/${payment.id}`, body), {
    invalidate: INV,
    onSuccess: () => {
      toast("Payment recorded");
      onClose();
    },
  });
  return (
    <FormModal
      open
      onClose={onClose}
      title={`Record payment · ${payment.label}`}
      width={520}
      pending={save.isPending}
      error={save.error}
      submitLabel="Save receipt"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(formValues(e.currentTarget));
      }}
    >
      <p className="text-sm text-ink-3">
        Installment of {money(payment.amount)} due {date(payment.dueDate)}. Enter the total received so far.
      </p>
      <FormGrid>
        <Field label="Received (₹)" required>
          <Input name="paidAmount" inputMode="numeric" defaultValue={payment.paidAmount || payment.amount} required autoFocus />
        </Field>
        <Field label="Received on">
          <Input name="paidAt" type="date" defaultValue={payment.paidAt ?? today()} />
        </Field>
        <Field label="Mode">
          <Select name="mode" defaultValue={payment.mode ?? "NEFT / RTGS"}>
            {PAYMENT_MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reference / UTR / cheque no.">
          <Input name="reference" defaultValue={payment.reference} />
        </Field>
      </FormGrid>
    </FormModal>
  );
}

function InstallmentModal({ bookingId, onClose }) {
  const toast = useToast();
  const save = useAction((body) => api.post(`/bookings/${bookingId}/payments`, body), {
    invalidate: INV,
    onSuccess: () => {
      toast("Installment added");
      onClose();
    },
  });
  return (
    <FormModal open onClose={onClose} title="Add installment" width={480} pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
      <Field label="Name" required>
        <Input name="label" placeholder="On 12th slab" required autoFocus />
      </Field>
      <FormGrid>
        <Field label="Amount (₹)" required>
          <Input name="amount" inputMode="numeric" required />
        </Field>
        <Field label="Due on" required>
          <Input name="dueDate" type="date" required />
        </Field>
      </FormGrid>
    </FormModal>
  );
}

export default function BookingPage() {
  const { id } = useParams();
  const session = useSession();
  const toast = useToast();
  const { data: b, error, refetch, isLoading } = useApi(`/bookings/${id}`);
  const [paying, setPaying] = useState(null);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const canEdit = session.can("bookings", "manage");
  const { data: freeParking } = useApi(b?.projectId && canEdit ? `/parking?project=${b.projectId}&status=available` : null);
  const cur = session.currency;
  const setStatus = useAction((status) => api.patch(`/bookings/${id}`, { status }), {
    invalidate: INV,
    onSuccess: () => (toast("Booking updated"), setConfirm(null)),
    onError: (e) => toast(e.message, "bad"),
  });

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  const scheduled = b.payments.reduce((s, p) => s + p.amount, 0);
  const paid = b.payments.reduce((s, p) => s + p.paidAmount, 0);
  const todayStr = today();
  const overdue = b.payments.filter((p) => p.dueDate < todayStr && p.paidAmount < p.amount).reduce((s, p) => s + p.amount - p.paidAmount, 0);
  const next = b.payments.find((p) => p.paidAmount < p.amount);
  const cancelled = b.status === "cancelled";

  return (
    <>
      <Link href="/bookings" className="label mb-5 inline-flex items-center gap-1.5 text-ink-3 hover:text-ink print:hidden">
        <ArrowLeft size={13} /> Bookings
      </Link>
      <header className="mb-6 flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="label text-ink-3">{b.bookingNo}</span>
            <Badge tone={tone(BOOKING_STATUSES, b.status)}>{label(BOOKING_STATUSES, b.status)}</Badge>
          </div>
          <h1 className="reveal font-display mt-4 text-[clamp(2rem,4vw,3.4rem)] leading-[0.95]">
            <span>
              {b.project} · {b.tower ? `${b.tower}-` : ""}
              {b.unitNo}
            </span>
          </h1>
          <p className="mt-2 text-sm text-ink-3">
            <Link href={`/customers/${b.customerId}`} className="text-ink hover:text-accent-ink">
              {b.customer}
            </Link>{" "}
            · booked {date(b.bookingDate)}
            {b.salesperson && <> · by {b.salesperson}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button icon={Printer} onClick={() => window.print()}>
            Print statement
          </Button>
          {canEdit && !cancelled && (
            <>
              {b.status === "booked" && (
                <Button onClick={() => setStatus.mutate("agreement")} loading={setStatus.isPending}>
                  Agreement signed
                </Button>
              )}
              {b.status !== "registered" && (
                <Button variant="primary" onClick={() => setConfirm("registered")}>
                  Mark registered
                </Button>
              )}
              <Button variant="danger" onClick={() => setConfirm("cancelled")}>
                Cancel booking
              </Button>
            </>
          )}
        </div>
      </header>

      <Stats className="mb-6">
        <Stat label="Agreement value" value={moneyShort(b.agreementValue, cur)} sub={b.discount ? `${moneyShort(b.discount, cur)} discount` : "No discount"} />
        <Stat label="Received" value={moneyShort(paid, cur)} sub={b.agreementValue ? `${Math.round((paid / b.agreementValue) * 100)}% of value` : undefined} />
        <Stat label="Balance" value={moneyShort(Math.max(0, b.agreementValue - paid), cur)} sub={next ? `Next: ${next.label} · ${date(next.dueDate)}` : "Fully paid"} />
        <Stat label="Overdue" value={moneyShort(overdue, cur)} tone={overdue ? "bad" : undefined} />
      </Stats>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <Panel
          index={1}
          title="Payment schedule"
          flush
          action={
            canEdit &&
            !cancelled && (
              <button onClick={() => setAdding(true)} className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink print:hidden">
                <Plus size={12} /> Installment
              </button>
            )
          }
        >
          {b.payments.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-3">No installments yet. Add the schedule agreed with the buyer.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Installment</Th>
                  <Th>Due</Th>
                  <Th align="right">Amount</Th>
                  <Th align="right">Received</Th>
                  <Th>Receipt</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {b.payments.map((p) => {
                  const full = p.paidAmount >= p.amount;
                  const late = !full && p.dueDate < todayStr;
                  return (
                    <Tr key={p.id}>
                      <Td>
                        <div className="flex items-center gap-2">
                          <span className={cx("flex h-5 w-5 shrink-0 items-center justify-center border", full ? "border-good/40 bg-good-bg text-good" : late ? "border-bad/40" : "border-line-strong")}>{full && <Check size={12} />}</span>
                          {p.label}
                        </div>
                      </Td>
                      <Td className={cx("whitespace-nowrap font-mono text-xs", late && "text-bad")}>{date(p.dueDate)}</Td>
                      <Td align="right">{money(p.amount, cur)}</Td>
                      <Td align="right" className={cx(p.paidAmount > 0 && !full && "text-warn")}>
                        {p.paidAmount ? money(p.paidAmount, cur) : "—"}
                      </Td>
                      <Td className="text-xs text-ink-3">{p.paidAt ? `${date(p.paidAt)} · ${p.mode ?? ""}${p.reference ? ` · ${p.reference}` : ""}` : ""}</Td>
                      <Td align="right" className="print:hidden">
                        {canEdit && !cancelled && (
                          <Button size="sm" variant={full ? "ghost" : "secondary"} onClick={() => setPaying(p)}>
                            {full ? "Edit" : "Record"}
                          </Button>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
                <tr>
                  <Td className="label text-ink-3">Total</Td>
                  <Td />
                  <Td align="right" className={cx(scheduled !== b.agreementValue && "text-warn")}>
                    {money(scheduled, cur)}
                  </Td>
                  <Td align="right">{money(paid, cur)}</Td>
                  <Td colSpan={2} className="text-xs text-ink-3">
                    {scheduled !== b.agreementValue && `Schedule differs from agreement value by ${money(Math.abs(b.agreementValue - scheduled), cur)}`}
                  </Td>
                </tr>
              </tbody>
            </Table>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel index={2} title={`Parking · ${b.parking.length}`}>
            <BookingParking booking={b} canEdit={canEdit} free={freeParking} />
          </Panel>
          <Panel index={3} title="Unit">
            {[
              ["Configuration", b.configuration],
              ["Area", b.areaSqft ? `${num(b.areaSqft)} sq ft` : null],
              ["Floor", b.floor === 0 ? "Ground" : b.floor],
              ["List price", money(b.listPrice, cur)],
              ["Rate", b.areaSqft ? `${money(Math.round(b.agreementValue / b.areaSqft), cur)} / sq ft` : null],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[110px_1fr] gap-3 border-b border-line py-2.5 text-sm last:border-b-0">
                <Label className="pt-0.5">{k}</Label>
                <span>{v ?? "—"}</span>
              </div>
            ))}
          </Panel>
          <Panel index={4} title="Buyer">
            {[
              ["Name", b.customer],
              ["Phone", b.customerPhone],
              ["Email", b.customerEmail],
              ["PAN", b.customerPan],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[110px_1fr] gap-3 border-b border-line py-2.5 text-sm last:border-b-0">
                <Label className="pt-0.5">{k}</Label>
                <span className="break-words">{v ?? "—"}</span>
              </div>
            ))}
            {b.notes && <p className="mt-3 border-t border-line pt-3 text-sm text-ink-2">{b.notes}</p>}
          </Panel>
        </div>
      </div>

      {paying && <PaymentModal payment={paying} onClose={() => setPaying(null)} />}
      {adding && <InstallmentModal bookingId={b.id} onClose={() => setAdding(false)} />}
      <Confirm
        open={confirm === "cancelled"}
        onClose={() => setConfirm(null)}
        onConfirm={() => setStatus.mutate("cancelled")}
        loading={setStatus.isPending}
        danger
        title={`Cancel ${b.bookingNo}?`}
        body="The unit goes back to available and the lead back to negotiation. Payments already recorded stay on file for refunds."
        confirmLabel="Cancel booking"
      />
      <Confirm
        open={confirm === "registered"}
        onClose={() => setConfirm(null)}
        onConfirm={() => setStatus.mutate("registered")}
        loading={setStatus.isPending}
        title="Mark as registered?"
        body="The sale deed is registered: the unit is marked sold."
        confirmLabel="Mark registered"
      />
    </>
  );
}
