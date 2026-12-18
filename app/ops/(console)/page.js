"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { useApi } from "@/lib/api";
import { money, relative } from "@/lib/format";
import { Button, ErrorState, Loading, PageHeader, Panel, Stat, Stats } from "@/components/ui";
import { BarList } from "@/components/charts";
import { NewWorkspace, StandingBadge } from "./ops-ui";
import { useOps } from "./shell";

export default function OpsOverview() {
  const admin = useOps();
  const [creating, setCreating] = useState(false);
  const { data, error, refetch, isLoading } = useApi("/ops/overview");

  return (
    <>
      <PageHeader
        index={1}
        section="Overview"
        title={`Hello, ${admin.name.split(" ")[0]}.`}
        description="Client workspaces, subscriptions and who needs a call today."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
            New workspace
          </Button>
        }
      />
      {isLoading && <Loading />}
      {error && <ErrorState error={error} retry={refetch} />}
      {data && (
        <div className="space-y-6">
          <Stats>
            <Stat label="Monthly recurring revenue" value={money(data.totals.mrr)} sub={`${data.totals.paying} paying workspace${data.totals.paying === 1 ? "" : "s"}`} />
            <Stat label="On free trial" value={data.totals.trials} sub="converting soon" />
            <Stat label="Trial ended · suspended" value={data.totals.trialEnded} tone={data.totals.trialEnded ? "bad" : undefined} sub="follow up to convert" />
            <Stat label="Payment overdue" value={data.totals.pastDue} tone={data.totals.pastDue ? "bad" : undefined} sub={`${data.totals.users} users across ${data.totals.workspaces} workspaces`} />
          </Stats>

          <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
            <Panel
              index={1}
              title={`Needs a follow-up · ${data.queueSize}`}
              flush
              action={
                <Link href="/ops/follow-ups" className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
                  Queue <ArrowUpRight size={12} />
                </Link>
              }
            >
              {data.queue.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-ink-3">Nobody to chase. Every trial and subscription is in good standing.</p>
              ) : (
                <ul>
                  {data.queue.map((w) => (
                    <li key={w.id} className="border-b border-line last:border-b-0">
                      <Link href={`/ops/workspaces/${w.id}`} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3.5 hover:bg-surface-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{w.name}</p>
                          <p className="truncate text-xs text-ink-3">
                            {w.owner?.name ?? "—"} · {w.planName} · {w.lastFollowUp ? `last: ${w.lastFollowUp.note}` : "no follow-up yet"}
                          </p>
                        </div>
                        <StandingBadge standing={w.standing} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel index={2} title="Plan mix">
              <BarList rows={data.byPlan.map((p) => ({ label: `${p.name} · ${money(p.price)}`, value: p.paying, sub: p.trial ? `+${p.trial} on trial` : undefined }))} format={(v) => `${v} paying`} />
              <p className="mt-5 border-t border-line pt-4 text-xs text-ink-3">MRR counts active and past-due subscriptions of active workspaces.</p>
            </Panel>
          </div>

          <Panel index={3} title="Recently created" flush>
            <ul>
              {data.recent.map((w) => (
                <li key={w.id} className="border-b border-line last:border-b-0">
                  <Link href={`/ops/workspaces/${w.id}`} className="grid grid-cols-[1fr_auto] items-center gap-4 px-4 py-3 hover:bg-surface-2 md:grid-cols-[1.4fr_1fr_auto_auto]">
                    <span className="truncate">{w.name}</span>
                    <span className="hidden truncate text-sm text-ink-3 md:block">{w.owner?.email}</span>
                    <span className="hidden text-xs text-ink-3 md:block">{relative(w.createdAt)}</span>
                    <StandingBadge standing={w.standing} />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
      <NewWorkspace open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
