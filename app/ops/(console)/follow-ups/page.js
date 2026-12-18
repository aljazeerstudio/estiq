"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, Phone, Zap } from "lucide-react";
import { useApi } from "@/lib/api";
import { date, dateTime, relative } from "@/lib/format";
import { Button, Empty, ErrorState, Loading, PageHeader } from "@/components/ui";
import { ActivateModal, FollowUpLog, StandingBadge } from "../ops-ui";

const URGENCY = { trial_ended: 0, past_due: 1, trial_ending: 2, suspended: 3, cancelled: 4 };

export default function OpsFollowUps() {
  const { data, error, refetch, isLoading } = useApi("/ops/workspaces?standing=followup");
  const [logging, setLogging] = useState(null);
  const [activating, setActivating] = useState(null);
  const rows = [...(data ?? [])].sort((a, b) => (URGENCY[a.standing.key] ?? 9) - (URGENCY[b.standing.key] ?? 9));

  return (
    <>
      <PageHeader
        index={3}
        section="Conversions"
        title="Follow-ups"
        description="Expired trials (suspended until they subscribe), trials about to end, overdue payments and scheduled callbacks. Log every call; activate a plan to reopen a workspace."
      />
      <div className="border border-line bg-surface">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data && rows.length === 0 && <Empty icon={BellRing} title="Nobody to chase" body="Every trial and subscription is in good standing." />}
        {rows.map((w, i) => (
          <div key={w.id} className="grid gap-4 border-b border-line px-4 py-4 last:border-b-0 lg:grid-cols-[40px_1.3fr_1.2fr_auto]">
            <span className="label pt-1 text-accent-ink">{String(i + 1).padStart(2, "0")}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/ops/workspaces/${w.id}`} className="font-display text-lg hover:text-accent-ink">
                  {w.name}
                </Link>
                <StandingBadge standing={w.standing} />
              </div>
              <p className="mt-1 text-sm text-ink-3">
                {w.owner ? `${w.owner.name} · ${w.owner.phone ?? w.owner.email}` : "No admin"} · {w.planName}
                {w.renewsOn && ` · ${w.subscriptionStatus === "trial" ? "trial ends" : "renews"} ${date(w.renewsOn)}`}
              </p>
              <p className="mt-1 text-xs text-ink-3">
                {w.usage.users} users · {w.usage.leads} leads · {w.usage.bookings} bookings · admin last seen {w.owner?.lastLoginAt ? relative(w.owner.lastLoginAt) : "never"}
              </p>
            </div>
            <div className="min-w-0 text-sm">
              {w.lastFollowUp ? (
                <>
                  <p className="line-clamp-2 text-ink-2">{w.lastFollowUp.note}</p>
                  <p className="mt-1 text-xs text-ink-3">
                    {relative(w.lastFollowUp.createdAt)}
                    {w.lastFollowUp.nextAt && <span className={new Date(w.lastFollowUp.nextAt) < new Date() ? "text-bad" : "text-accent-ink"}> · next {dateTime(w.lastFollowUp.nextAt)}</span>}
                  </p>
                </>
              ) : (
                <p className="text-ink-3">Not contacted yet</p>
              )}
            </div>
            <div className="flex flex-wrap items-start gap-1.5">
              {w.owner?.phone && (
                <a href={`tel:${w.owner.phone.replace(/\s/g, "")}`}>
                  <Button size="sm" icon={Phone} aria-label="Call" />
                </a>
              )}
              <Button size="sm" onClick={() => setLogging(w)}>
                Log
              </Button>
              <Button size="sm" variant="primary" icon={Zap} onClick={() => setActivating(w)}>
                Activate
              </Button>
            </div>
          </div>
        ))}
      </div>
      {logging && <FollowUpLog workspace={logging} onClose={() => setLogging(null)} />}
      {activating && <ActivateModal workspace={activating} onClose={() => setActivating(null)} />}
    </>
  );
}
