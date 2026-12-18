"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useApi } from "@/lib/api";
import { money, moneyShort, num } from "@/lib/format";
import { planFor } from "@/lib/plans";
import { BarList, Funnel, TrendBars } from "@/components/charts";
import { Avatar, ErrorState, Loading, PageHeader, Panel, Stat, Stats, Table, Tabs, Td, Th, Tr, Upgrade } from "@/components/ui";
import { useSession } from "@/components/session";

const pct = (v) => `${Math.round(v * 100)}%`;

function downloadCsv(name, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function CsvButton({ name, rows }) {
  return (
    <button onClick={() => downloadCsv(name, rows)} className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
      <Download size={12} /> CSV
    </button>
  );
}

export default function ReportsPage() {
  const session = useSession();
  const allowed = session.hasFeature("reports");
  const [months, setMonths] = useState("6");
  const { data, error, refetch, isLoading } = useApi(allowed ? `/reports?months=${months}` : null, { placeholderData: (p) => p });
  const cur = session.currency;

  if (!allowed) {
    return (
      <>
        <PageHeader index={4} section="Engage" title="Reports" />
        <Upgrade feature="Reports & analytics" message={`Source ROI, team performance, sell-through and collections aging. Included in ${planFor("reports").name} and Elite.`} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        index={4}
        section="Engage"
        title="Reports"
        description="Where buyers come from, who converts them, what sells and what's owed."
        actions={
          <Tabs
            value={months}
            onChange={setMonths}
            items={[
              { value: "3", label: "3 months" },
              { value: "6", label: "6 months" },
              { value: "12", label: "12 months" },
            ]}
          />
        }
      />
      {isLoading && <Loading />}
      {error && <ErrorState error={error} retry={refetch} />}
      {data && (
        <div className="space-y-6">
          <Stats>
            <Stat label="Leads" value={num(data.totals.leads)} sub={`${data.totals.visits} site visits completed`} />
            <Stat label="Lead → booking" value={pct(data.totals.conversion)} sub={`${data.totals.won} won · ${data.totals.lost} lost`} />
            <Stat label="Booking value" value={moneyShort(data.totals.bookingValue, cur)} sub={`${data.totals.bookings} units`} />
            <Stat label="Collected" value={moneyShort(data.totals.collected, cur)} />
          </Stats>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel index={1} title="Leads per month">
              <TrendBars height={180} data={data.monthly.map((m) => ({ label: m.month, value: m.leads }))} format={num} />
            </Panel>
            <Panel index={2} title="Booking value per month">
              <TrendBars height={180} data={data.monthly.map((m) => ({ label: m.month, value: m.value }))} format={(v) => moneyShort(v, cur)} />
            </Panel>
            <Panel index={3} title="Collections per month">
              <TrendBars height={180} data={data.monthly.map((m) => ({ label: m.month, value: m.collected }))} format={(v) => moneyShort(v, cur)} />
            </Panel>
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
            <Panel index={4} title="Conversion funnel">
              <Funnel steps={data.funnel} />
              <p className="mt-4 text-xs text-ink-3">Leads created in the period, by the furthest stage they reached. Percentages are step-to-step.</p>
            </Panel>
            <Panel index={5} title="Source performance" flush action={<CsvButton name="sources" rows={data.sources} />}>
              <Table>
                <thead>
                  <tr>
                    <Th>Source</Th>
                    <Th align="right">Leads</Th>
                    <Th align="right">Visited</Th>
                    <Th align="right">Won</Th>
                    <Th>Conversion</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.map((s) => {
                    const top = Math.max(...data.sources.map((x) => x.conversion), 0.0001);
                    return (
                      <Tr key={s.source}>
                        <Td>{s.source}</Td>
                        <Td align="right">{s.leads}</Td>
                        <Td align="right">{s.visited}</Td>
                        <Td align="right">{s.won}</Td>
                        <Td className="min-w-36">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 bg-surface-2">
                              <div className="h-full bg-accent" style={{ width: `${(s.conversion / top) * 100}%` }} />
                            </div>
                            <span className="w-10 text-right font-mono text-xs">{pct(s.conversion)}</span>
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </Panel>
          </div>

          <Panel index={6} title="Team performance" flush action={<CsvButton name="team" rows={data.agents.map(({ id, ...a }) => a)} />}>
            {data.agents.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-3">No activity in this period.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>#</Th>
                    <Th>Person</Th>
                    <Th align="right">Leads</Th>
                    <Th align="right">Follow-ups done</Th>
                    <Th align="right">Visits</Th>
                    <Th align="right">Bookings</Th>
                    <Th align="right">Value</Th>
                    <Th align="right">Win rate</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.agents.map((a, i) => (
                    <Tr key={a.id}>
                      <Td className="font-mono text-xs text-ink-3">{String(i + 1).padStart(2, "0")}</Td>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={a.name} size={26} />
                          <div>
                            <div>{a.name}</div>
                            <div className="text-xs text-ink-3">{a.designation}</div>
                          </div>
                        </div>
                      </Td>
                      <Td align="right">{a.leads}</Td>
                      <Td align="right">{a.followUps}</Td>
                      <Td align="right">{a.visits}</Td>
                      <Td align="right">{a.bookings}</Td>
                      <Td align="right">{money(a.value, cur)}</Td>
                      <Td align="right">{a.leads ? pct(a.won / a.leads) : "—"}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>

          <Panel index={7} title="Project sell-through" flush action={<CsvButton name="projects" rows={data.projects.map(({ id, ...p }) => p)} />}>
            <Table>
              <thead>
                <tr>
                  <Th>Project</Th>
                  <Th align="right">Units</Th>
                  <Th align="right">Available</Th>
                  <Th>Sold</Th>
                  <Th align="right">Booked value</Th>
                  <Th align="right">Unsold at list</Th>
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => (
                  <Tr key={p.id}>
                    <Td>{p.name}</Td>
                    <Td align="right">{p.total}</Td>
                    <Td align="right">{p.available}</Td>
                    <Td className="min-w-40">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 bg-surface-2">
                          <div className="h-full bg-accent" style={{ width: `${p.sellThrough * 100}%` }} />
                        </div>
                        <span className="w-10 text-right font-mono text-xs">{pct(p.sellThrough)}</span>
                      </div>
                    </Td>
                    <Td align="right">{moneyShort(p.bookingValue, cur)}</Td>
                    <Td align="right">{moneyShort(p.unsoldValue, cur)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel index={8} title="Why leads were lost">
              <BarList rows={data.lostReasons.map((r) => ({ label: r.reason, value: r.n }))} emptyLabel="No lost leads in this period" />
            </Panel>
            <Panel index={9} title="Overdue collections · aging">
              <BarList
                rows={[
                  { label: "Up to 30 days", value: data.aging.b0 },
                  { label: "31 to 60 days", value: data.aging.b30 },
                  { label: "61 to 90 days", value: data.aging.b60 },
                  { label: "Over 90 days", value: data.aging.b90 },
                ]}
                format={(v) => money(v, cur)}
              />
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
