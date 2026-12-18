"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Flame, Plus, Search, Users } from "lucide-react";
import { api, qs, useAction, useApi } from "@/lib/api";
import { date, moneyShort, relative } from "@/lib/format";
import { LEAD_SOURCES, LEAD_STATUSES, TEMPERATURES, leadStatus } from "@/lib/realestate";
import { Badge, Button, Empty, ErrorState, Input, Loading, PageHeader, Select, Table, Tabs, Td, Th, Tr, cx, useUrlFlag } from "@/components/ui";
import { LeadForm } from "@/components/forms";
import { useOptions } from "@/components/pickers";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

function budget(min, max, cur) {
  if (!min && !max) return "—";
  if (min && max) return `${moneyShort(min, cur)} to ${moneyShort(max, cur).replace(/^₹/, "")}`;
  return moneyShort(min || max, cur);
}

export default function LeadsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const toast = useToast();
  const options = useOptions();
  const [status, setStatus] = useState("open");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [filters, setFilters] = useState({ source: "", temperature: "", assignee: "", project: "" });
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useUrlFlag(params, router, "new", "/leads");

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const path = `/leads${qs({ status: status === "all" ? "" : status, q: term, page, ...filters })}`;
  const { data, error, refetch, isLoading } = useApi(path, { placeholderData: (prev) => prev });
  const setLeadStatus = useAction(({ id, status }) => api.patch(`/leads/${id}`, { status }), {
    invalidate: ["/leads", "/dashboard", "/badges"],
    onSuccess: () => toast("Status updated"),
    onError: (e) => toast(e.message, "bad"),
  });

  const counts = data?.counts ?? {};
  const openCount = LEAD_STATUSES.filter((s) => !["won", "lost"].includes(s.key)).reduce((sum, s) => sum + (counts[s.key] ?? 0), 0);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const setFilter = (k) => (e) => {
    setFilters((f) => ({ ...f, [k]: e.target.value }));
    setPage(1);
  };
  const canEdit = session.can("leads", "manage");

  return (
    <>
      <PageHeader
        index={2}
        section="Sales"
        title="Leads"
        description="Every enquiry from portals, ads, walk-ins and referrals: qualify it, visit it, book it."
        actions={
          canEdit && (
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
              New lead
            </Button>
          )
        }
      />

      <Tabs
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        items={[
          { value: "open", label: "Open", count: openCount },
          ...LEAD_STATUSES.map((s) => ({ value: s.key, label: s.label, count: counts[s.key] ?? 0 })),
          { value: "all", label: "All", count: all },
        ]}
      />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or email" className="pl-9" aria-label="Search leads" />
        </div>
        <Select value={filters.source} onChange={setFilter("source")} placeholder="All sources" className="w-auto min-w-36" aria-label="Source">
          {LEAD_SOURCES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <Select value={filters.temperature} onChange={setFilter("temperature")} placeholder="Any temperature" className="w-auto min-w-36" aria-label="Temperature">
          {TEMPERATURES.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </Select>
        <Select value={filters.project} onChange={setFilter("project")} placeholder="All projects" className="w-auto min-w-36" aria-label="Project">
          {options.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {session.scope !== "own" && (
          <Select value={filters.assignee} onChange={setFilter("assignee")} placeholder="Everyone" className="w-auto min-w-36" aria-label="Assigned to">
            <option value="me">Assigned to me</option>
            <option value="none">Unassigned</option>
            {options.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        )}
        {data && <span className="label ml-auto text-ink-3">{data.total} leads</span>}
      </div>

      <div className="mt-4 border border-line bg-surface">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data && data.rows.length === 0 && (
          <Empty
            icon={Users}
            title={term || Object.values(filters).some(Boolean) ? "No leads match" : "No leads here yet"}
            body={term ? "Try another name or number." : "New enquiries land here. Add one to get started."}
            action={canEdit && <Button onClick={() => setCreating(true)} icon={Plus}>New lead</Button>}
          />
        )}
        {data && data.rows.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Lead</Th>
                <Th>Status</Th>
                <Th>Interest</Th>
                <Th>Budget</Th>
                <Th>Source</Th>
                {session.scope !== "own" && <Th>Assigned</Th>}
                <Th>Next follow-up</Th>
                <Th align="right">Added</Th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((l) => (
                <Tr key={l.id} onClick={() => router.push(`/leads/${l.id}`)}>
                  <Td>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{l.name}</span>
                      {l.temperature === "hot" && <Flame size={13} className="text-bad" aria-label="Hot" />}
                    </div>
                    <div className="text-xs text-ink-3">{l.phone ?? l.email ?? "—"}</div>
                  </Td>
                  <Td>
                    {canEdit ? (
                      <select
                        value={l.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (next === "lost") return router.push(`/leads/${l.id}?lost=1`);
                          setLeadStatus.mutate({ id: l.id, status: next });
                        }}
                        className="select-chevron h-7 cursor-pointer appearance-none border border-line bg-transparent pl-2 pr-7 font-mono text-[0.68rem] uppercase tracking-[0.05em] hover:border-line-strong"
                        aria-label={`Status of ${l.name}`}
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Badge tone={leadStatus(l.status).tone}>{leadStatus(l.status).label}</Badge>
                    )}
                  </Td>
                  <Td>
                    <div className="truncate">{l.project ?? "—"}</div>
                    <div className="text-xs text-ink-3">{l.configuration ?? ""}</div>
                  </Td>
                  <Td className="tabular whitespace-nowrap">{budget(l.budgetMin, l.budgetMax, session.currency)}</Td>
                  <Td className="whitespace-nowrap text-ink-2">{l.source ?? "—"}</Td>
                  {session.scope !== "own" && <Td className="whitespace-nowrap text-ink-2">{l.assignee ?? <span className="text-ink-3">Unassigned</span>}</Td>}
                  <Td className="whitespace-nowrap">
                    {l.nextFollowUp ? (
                      <span className={cx("font-mono text-xs", new Date(l.nextFollowUp) < new Date() ? "text-bad" : "text-ink-2")}>{relative(l.nextFollowUp)}</span>
                    ) : (
                      <span className="text-xs text-ink-3">None</span>
                    )}
                  </Td>
                  <Td align="right" className="whitespace-nowrap text-xs text-ink-3">
                    {date(l.createdAt, { day: "numeric", month: "short" })}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {data && data.pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3">
            <span className="label text-ink-3">
              Page {data.page} of {data.pages}
            </span>
            <div className="flex gap-2">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <LeadForm open={creating} onClose={() => setCreating(false)} onSaved={(row) => router.push(`/leads/${row.id}`)} />
    </>
  );
}
