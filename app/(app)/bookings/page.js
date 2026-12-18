"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { IndianRupee, Phone, Plus, Search } from "lucide-react";
import { useApi } from "@/lib/api";
import { date, money, moneyShort } from "@/lib/format";
import { BOOKING_STATUSES, label, tone } from "@/lib/realestate";
import { Badge, Button, Empty, ErrorState, Input, Loading, PageHeader, Select, Stat, Stats, Table, Tabs, Td, Th, Tr, cx, useInitial } from "@/components/ui";
import { BookingForm } from "@/components/booking-form";
import { useOptions } from "@/components/pickers";
import { useSession } from "@/components/session";

function Collections({ range, cur }) {
  const { data, error, refetch, isLoading } = useApi(`/bookings/collections?range=${range}`);
  const now = useInitial(() => Date.now());
  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data.length) return <Empty icon={IndianRupee} title={range === "overdue" ? "Nothing overdue" : "Nothing due in 30 days"} body={range === "overdue" ? "Every installment that has fallen due is paid." : undefined} />;
  const total = data.reduce((s, p) => s + (p.amount - p.paidAmount), 0);
  return (
    <>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="label text-ink-3">{data.length} installments</span>
        <span className={cx("tabular text-sm", range === "overdue" && "text-bad")}>{money(total, cur)} to collect</span>
      </div>
      <Table>
        <thead>
          <tr>
            <Th>Due</Th>
            <Th>Customer</Th>
            <Th>Unit</Th>
            <Th>Installment</Th>
            <Th align="right">Balance</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {data.map((p) => {
            const days = Math.round((now - new Date(`${p.dueDate}T00:00:00`).getTime()) / 86400e3);
            return (
              <Tr key={p.id}>
                <Td className="whitespace-nowrap">
                  <span className="font-mono text-xs">{date(p.dueDate)}</span>
                  {range === "overdue" && <span className="ml-2 font-mono text-[0.7rem] text-bad">{days}d late</span>}
                </Td>
                <Td>
                  <div>{p.customer}</div>
                  <div className="text-xs text-ink-3">{p.customerPhone}</div>
                </Td>
                <Td className="text-ink-2">
                  {p.project} · {p.tower ? `${p.tower}-` : ""}
                  {p.unitNo}
                </Td>
                <Td className="text-ink-2">{p.label}</Td>
                <Td align="right">{money(p.amount - p.paidAmount, cur)}</Td>
                <Td align="right" className="whitespace-nowrap">
                  <div className="flex justify-end gap-1.5">
                    {p.customerPhone && (
                      <a href={`tel:${p.customerPhone.replace(/\s/g, "")}`}>
                        <Button size="sm" icon={Phone} aria-label="Call" />
                      </a>
                    )}
                    <Link href={`/bookings/${p.bookingId}`}>
                      <Button size="sm">Open</Button>
                    </Link>
                  </div>
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
    </>
  );
}

export default function BookingsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const { projects } = useOptions();
  const [tab, setTab] = useState("bookings");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("");
  const [project, setProject] = useState("");
  const [preset, setPreset] = useState(() =>
    params.get("new") === "1" ? { customerId: params.get("customer") ?? undefined, leadId: params.get("lead") ?? undefined, unitId: params.get("unit") ?? undefined } : null
  );
  const cur = session.currency;
  const { data, error, refetch, isLoading } = useApi(`/bookings?${new URLSearchParams(Object.entries({ q: term, status, project }).filter(([, v]) => v))}`, { placeholderData: (p) => p });

  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (params.get("new") === "1") router.replace("/bookings");
  }, [params, router]);

  const s = data?.summary;

  return (
    <>
      <PageHeader
        index={3}
        section="Inventory"
        title="Bookings & payments"
        description="Every unit booked, its payment schedule and what's been collected against it."
        actions={
          session.can("bookings", "manage") && (
            <Button variant="primary" icon={Plus} onClick={() => setPreset({})}>
              New booking
            </Button>
          )
        }
      />
      {s && (
        <Stats className="mb-6">
          <Stat label="Live bookings" value={s.count} sub={moneyShort(s.value, cur) + " agreement value"} />
          <Stat label="Collected" value={moneyShort(s.collected, cur)} sub={s.value ? `${Math.round((s.collected / s.value) * 100)}% of value` : undefined} />
          <Stat label="Outstanding" value={moneyShort(s.outstanding, cur)} />
          <Stat label="Overdue" value={moneyShort(s.overdue, cur)} tone={s.overdue > 0 ? "bad" : undefined} sub="installments past due" />
        </Stats>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "bookings", label: "Bookings", count: data?.rows.length },
          { value: "overdue", label: "Overdue installments" },
          { value: "upcoming", label: "Due in 30 days" },
        ]}
      />

      {tab === "bookings" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer, booking or unit no." className="pl-9" aria-label="Search bookings" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" className="w-auto min-w-40" aria-label="Status">
            {BOOKING_STATUSES.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </Select>
          <Select value={project} onChange={(e) => setProject(e.target.value)} placeholder="All projects" className="w-auto min-w-40" aria-label="Project">
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      <div className="mt-4 border border-line bg-surface">
        {tab !== "bookings" ? (
          <Collections range={tab === "overdue" ? "overdue" : "30d"} cur={cur} />
        ) : (
          <>
            {isLoading && <Loading />}
            {error && <ErrorState error={error} retry={refetch} />}
            {data?.rows.length === 0 && <Empty icon={IndianRupee} title="No bookings yet" body="Book a unit from a lead, a customer or the inventory grid." />}
            {data?.rows.length > 0 && (
              <Table>
                <thead>
                  <tr>
                    <Th>Booking</Th>
                    <Th>Customer</Th>
                    <Th>Unit</Th>
                    <Th align="right">Value</Th>
                    <Th>Collected</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((b) => {
                    const pct = b.agreementValue ? Math.min(100, (b.paid / b.agreementValue) * 100) : 0;
                    return (
                      <Tr key={b.id} onClick={() => router.push(`/bookings/${b.id}`)}>
                        <Td>
                          <div className="font-mono text-xs">{b.bookingNo}</div>
                          <div className="text-xs text-ink-3">{date(b.bookingDate)}</div>
                        </Td>
                        <Td>
                          <div>{b.customer}</div>
                          <div className="text-xs text-ink-3">{b.salesperson ?? ""}</div>
                        </Td>
                        <Td>
                          <div>{b.project}</div>
                          <div className="text-xs text-ink-3">
                            {b.tower ? `${b.tower}-` : ""}
                            {b.unitNo} · {b.configuration}
                          </div>
                        </Td>
                        <Td align="right">{moneyShort(b.agreementValue, cur)}</Td>
                        <Td className="min-w-40">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 bg-surface-2">
                              <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="w-10 text-right font-mono text-[0.7rem] text-ink-3">{Math.round(pct)}%</span>
                          </div>
                          {b.overdue > 0 && <div className="mt-1 font-mono text-[0.7rem] text-bad">{moneyShort(b.overdue, cur)} overdue</div>}
                        </Td>
                        <Td>
                          <Badge tone={tone(BOOKING_STATUSES, b.status)}>{label(BOOKING_STATUSES, b.status)}</Badge>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </>
        )}
      </div>

      {preset && <BookingForm open onClose={() => setPreset(null)} preset={preset} onSaved={(row) => router.push(`/bookings/${row.id}`)} />}
    </>
  );
}
