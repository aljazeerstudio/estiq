"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Plus, Search } from "lucide-react";
import { useApi } from "@/lib/api";
import { date, money } from "@/lib/format";
import { Button, Empty, ErrorState, Input, Loading, PageHeader, Table, Tabs, Td, Th, Tr } from "@/components/ui";
import { NewWorkspace, StandingBadge } from "../ops-ui";

export default function WorkspacesPage() {
  const router = useRouter();
  const [standing, setStanding] = useState("");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, error, refetch, isLoading } = useApi(`/ops/workspaces?${new URLSearchParams(Object.entries({ q: term, standing }).filter(([, v]) => v))}`, { placeholderData: (p) => p });

  return (
    <>
      <PageHeader
        index={2}
        section="Clients"
        title="Workspaces"
        description="Every client company on Estiq: their plan, trial or renewal, and usage."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
            New workspace
          </Button>
        }
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs
          value={standing}
          onChange={setStanding}
          items={[
            { value: "", label: "All" },
            { value: "active", label: "Paying" },
            { value: "trial", label: "On trial" },
            { value: "trial_ended", label: "Trial ended" },
            { value: "past_due", label: "Overdue" },
            { value: "suspended", label: "Suspended" },
            { value: "cancelled", label: "Cancelled" },
          ]}
        />
        <div className="relative mb-1 w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company, admin name or email" className="pl-9" />
        </div>
      </div>
      <div className="mt-4 border border-line bg-surface">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data?.length === 0 && <Empty icon={Building2} title="No workspaces here" action={<Button icon={Plus} onClick={() => setCreating(true)}>New workspace</Button>} />}
        {data?.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Company</Th>
                <Th>Admin</Th>
                <Th>Plan</Th>
                <Th>Standing</Th>
                <Th>Renews / trial ends</Th>
                <Th align="right">Users</Th>
                <Th align="right">Leads</Th>
                <Th align="right">Bookings</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((w) => (
                <Tr key={w.id} onClick={() => router.push(`/ops/workspaces/${w.id}`)}>
                  <Td>
                    <div className="font-medium">{w.name}</div>
                    <div className="text-xs text-ink-3">{w.city ?? ""}</div>
                  </Td>
                  <Td>
                    <div>{w.owner?.name ?? "—"}</div>
                    <div className="text-xs text-ink-3">{w.owner?.email}</div>
                  </Td>
                  <Td>
                    <div>{w.planName}</div>
                    <div className="text-xs text-ink-3">{money(w.price)}/mo</div>
                  </Td>
                  <Td>
                    <StandingBadge standing={w.standing} />
                  </Td>
                  <Td className="font-mono text-xs">{date(w.renewsOn)}</Td>
                  <Td align="right">
                    {w.usage.users}
                    {w.limits.users ? <span className="text-ink-3">/{w.limits.users}</span> : ""}
                  </Td>
                  <Td align="right">{w.usage.leads}</Td>
                  <Td align="right">{w.usage.bookings}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      <NewWorkspace open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
