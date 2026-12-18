"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarClock, MapPin, Phone, Plus } from "lucide-react";
import { useApi } from "@/lib/api";
import { date, money, moneyShort, num, time } from "@/lib/format";
import { label, BOOKING_STATUSES, tone } from "@/lib/realestate";
import { BarList, Legend, SERIES, StackBar, TrendBars } from "@/components/charts";
import { Badge, Button, Delta, Empty, ErrorState, Loading, PageHeader, Panel, Stat, Stats, cx } from "@/components/ui";
import { useSession } from "@/components/session";
import { Portfolio3D } from "@/components/portfolio-3d";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const FU_ICON = { call: Phone, whatsapp: Phone, email: Phone, meeting: CalendarClock };

export default function DashboardPage() {
  const session = useSession();
  const { data, error, refetch, isLoading } = useApi("/dashboard", { refetchInterval: 120_000 });
  const cur = session.currency;
  const first = session.user.name.split(" ")[0];

  return (
    <>
      <PageHeader
        index={1}
        section="Overview"
        title={`${greeting()}, ${first}.`}
        description={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={
          <>
            {session.can("visits", "manage") && (
              <Link href="/site-visits?new=1">
                <Button icon={MapPin}>Schedule visit</Button>
              </Link>
            )}
            {session.can("leads", "manage") && (
              <Link href="/leads?new=1">
                <Button variant="primary" icon={Plus}>
                  New lead
                </Button>
              </Link>
            )}
          </>
        }
      />

      {isLoading && <Loading />}
      {error && <ErrorState error={error} retry={refetch} />}
      {data && (
        <div className="space-y-6">
          <Stats>
            <Stat
              label="New leads · this month"
              value={num(data.leads?.thisMonth ?? 0)}
              delta={data.leads && <Delta now={data.leads.thisMonth} before={data.leads.lastMonth} />}
              sub={data.leads ? `${data.leads.hot} hot in pipeline` : "—"}
            />
            <Stat label="Site visits · this week" value={num(data.visits?.thisWeek ?? 0)} sub={data.visits ? `${data.visits.completedThisMonth} completed this month` : "—"} />
            <Stat
              label="Bookings · this month"
              value={moneyShort(data.bookings?.thisMonth.v ?? 0, cur)}
              delta={data.bookings && <Delta now={data.bookings.thisMonth.v} before={data.bookings.lastMonth.v} />}
              sub={data.bookings ? `${data.bookings.thisMonth.n} unit${data.bookings.thisMonth.n === 1 ? "" : "s"}` : "—"}
            />
            <Stat
              label="Collected · this month"
              value={moneyShort(data.bookings?.collectedThisMonth ?? 0, cur)}
              sub={data.bookings ? <span className={cx(data.bookings.overdue > 0 && "text-bad")}>{moneyShort(data.bookings.overdue, cur)} overdue</span> : "—"}
            />
          </Stats>

          {data.inventory?.length > 0 && <Portfolio3D projects={data.inventory.map((p) => ({ id: p.id, name: p.name }))} currency={cur} />}

          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            {data.bookings && (
              <Panel
                index={1}
                title="Booking value · 6 months"
                action={
                  <Link href="/bookings" className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                    Bookings <ArrowUpRight size={12} />
                  </Link>
                }
              >
                <TrendBars data={data.months.map((m, i) => ({ label: m, value: data.bookings.trend[i] }))} format={(v) => moneyShort(v, cur)} />
                <p className="mt-2 text-xs text-ink-3">
                  {data.bookings.trendCount.reduce((a, b) => a + b, 0)} units booked in six months · {money(data.bookings.trend.reduce((a, b) => a + b, 0), cur)}
                </p>
              </Panel>
            )}
            {data.leads && (
              <Panel
                index={2}
                title="Pipeline by stage"
                action={
                  <Link href="/leads" className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                    {data.leads.open} open <ArrowUpRight size={12} />
                  </Link>
                }
              >
                <BarList rows={data.leads.funnel.map((f) => ({ label: f.label, value: f.n }))} format={num} />
              </Panel>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {data.followUps && (
              <Panel
                index={3}
                title={`Follow-ups due · ${data.followUps.total}`}
                flush
                action={
                  <Link href="/follow-ups" className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                    All <ArrowUpRight size={12} />
                  </Link>
                }
              >
                {data.followUps.due.length === 0 ? (
                  <Empty icon={CalendarClock} title="All caught up" body="No follow-ups due today." />
                ) : (
                  <ul>
                    {data.followUps.due.map((f) => {
                      const overdue = new Date(f.dueAt) < new Date(new Date().setHours(0, 0, 0, 0));
                      const Icon = FU_ICON[f.type] ?? Phone;
                      return (
                        <li key={f.id} className="border-b border-line last:border-b-0">
                          <Link href={f.leadId ? `/leads/${f.leadId}` : `/customers/${f.customerId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                            <Icon size={14} className="shrink-0 text-ink-3" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm">{f.lead ?? f.customer}</p>
                              <p className="truncate text-xs text-ink-3">{f.notes ?? f.type}</p>
                            </div>
                            <span className={cx("shrink-0 font-mono text-xs", overdue ? "text-bad" : "text-ink-3")}>{overdue ? date(f.dueAt, { day: "numeric", month: "short" }) : time(f.dueAt)}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            )}
            {data.visits && (
              <Panel
                index={4}
                title="Upcoming site visits"
                flush
                action={
                  <Link href="/site-visits" className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                    Calendar <ArrowUpRight size={12} />
                  </Link>
                }
              >
                {data.visits.upcoming.length === 0 ? (
                  <Empty icon={MapPin} title="No visits scheduled" body="Schedule one from a lead." />
                ) : (
                  <ul>
                    {data.visits.upcoming.map((v) => (
                      <li key={v.id} className="border-b border-line last:border-b-0">
                        <Link href={`/leads/${v.leadId}`} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 px-4 py-3 hover:bg-surface-2">
                          <div className="border-r border-line pr-3">
                            <p className="font-display text-xl leading-none tabular">{new Date(v.scheduledAt).getDate()}</p>
                            <p className="label mt-1 text-ink-3">{new Date(v.scheduledAt).toLocaleDateString("en-IN", { month: "short" })}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm">{v.lead}</p>
                            <p className="truncate text-xs text-ink-3">
                              {v.project ?? "Project not set"} · {v.assignee ?? "Unassigned"}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-xs">{time(v.scheduledAt)}</p>
                            {v.pickup && <p className="label mt-1 text-accent-ink">Pickup</p>}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {data.leads && (
              <Panel index={5} title="Lead sources · 6 months">
                <BarList rows={data.leads.sources.slice(0, 8).map((s) => ({ label: s.source, value: s.n, sub: s.won ? `${s.won} won` : undefined }))} format={num} />
              </Panel>
            )}
            {data.inventory && (
              <Panel
                index={6}
                title="Inventory"
                action={
                  <Link href="/properties" className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                    Properties <ArrowUpRight size={12} />
                  </Link>
                }
              >
                {data.inventory.length === 0 ? (
                  <Empty title="No units yet" body="Add a project and its units under Properties." />
                ) : (
                  <div className="space-y-5">
                    {data.inventory.map((p) => (
                      <div key={p.id}>
                        <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                          <Link href={`/properties/${p.id}`} className="truncate hover:text-accent-ink">
                            {p.name}
                          </Link>
                          <span className="shrink-0 font-mono text-xs text-ink-3">
                            {p.available}/{p.total} available
                          </span>
                        </div>
                        <StackBar
                          segments={[
                            { label: "Available", value: p.available, color: SERIES[0] },
                            { label: "Booked", value: p.booked, color: SERIES[1] },
                            { label: "Sold", value: p.sold, color: SERIES[2] },
                            { label: "Hold / blocked", value: p.hold, color: SERIES[3] },
                          ]}
                        />
                        <Legend
                          className="mt-2"
                          items={[
                            { label: "Available", value: p.available, color: SERIES[0] },
                            { label: "Booked", value: p.booked, color: SERIES[1] },
                            { label: "Sold", value: p.sold, color: SERIES[2] },
                            { label: "Hold", value: p.hold, color: SERIES[3] },
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            )}
          </div>

          {data.bookings && (
            <Panel index={7} title="Recent bookings" flush>
              {data.bookings.recent.length === 0 ? (
                <Empty title="No bookings yet" body="Bookings appear here as soon as a unit is booked." />
              ) : (
                <ul>
                  {data.bookings.recent.map((b) => (
                    <li key={b.id} className="border-b border-line last:border-b-0">
                      <Link href={`/bookings/${b.id}`} className="grid grid-cols-[1fr_auto] items-center gap-4 px-4 py-3 hover:bg-surface-2 sm:grid-cols-[110px_1fr_1fr_auto_auto]">
                        <span className="hidden font-mono text-xs text-ink-3 sm:block">{b.bookingNo}</span>
                        <span className="truncate text-sm">{b.customer}</span>
                        <span className="hidden truncate text-sm text-ink-3 sm:block">
                          {b.project} · {b.tower ? `${b.tower}-` : ""}
                          {b.unitNo} · {b.configuration}
                        </span>
                        <span className="hidden sm:block">
                          <Badge tone={tone(BOOKING_STATUSES, b.status)}>{label(BOOKING_STATUSES, b.status)}</Badge>
                        </span>
                        <span className="text-right">
                          <span className="block tabular text-sm">{moneyShort(b.value, cur)}</span>
                          <span className="block text-xs text-ink-3">{date(b.bookingDate)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
