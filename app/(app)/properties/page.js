"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building, Plus } from "lucide-react";
import { useApi } from "@/lib/api";
import { date, moneyShort, num } from "@/lib/format";
import { PROJECT_STATUSES, PROJECT_TYPES, label, tone } from "@/lib/realestate";
import { Legend, SERIES, StackBar } from "@/components/charts";
import { Badge, Button, Empty, ErrorState, Label, Loading, PageHeader, Stat, Stats, useUrlFlag } from "@/components/ui";
import { ProjectForm } from "@/components/project-form";
import { useSession } from "@/components/session";

export default function PropertiesPage() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const [creating, setCreating] = useUrlFlag(params, router, "new", "/properties");
  const { data, error, refetch, isLoading } = useApi("/projects");
  const cur = session.currency;

  const rows = data?.rows ?? [];
  const totals = rows.reduce(
    (t, p) => ({ units: t.units + p.units.total, available: t.available + p.units.available, sold: t.sold + p.units.booked + p.units.sold, value: t.value + p.inventoryValue }),
    { units: 0, available: 0, sold: 0, value: 0 }
  );
  const atLimit = data?.limit !== null && data?.limit !== undefined && rows.length >= data.limit;

  return (
    <>
      <PageHeader
        index={3}
        section="Inventory"
        title="Properties"
        description="Projects, towers and units with live availability. Booking a unit updates it everywhere."
        meta={data?.limit ? <Label>{`${rows.length} of ${data.limit} projects on ${session.subscription.plan.name}`}</Label> : null}
        actions={
          session.can("properties", "manage") && (
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)} disabled={atLimit} title={atLimit ? "Project limit reached for your plan" : undefined}>
              New project
            </Button>
          )
        }
      />

      {isLoading && <Loading />}
      {error && <ErrorState error={error} retry={refetch} />}
      {data && (
        <>
          <Stats className="mb-6">
            <Stat label="Projects" value={rows.length} />
            <Stat label="Units" value={num(totals.units)} />
            <Stat label="Available" value={num(totals.available)} sub={totals.units ? `${Math.round((totals.available / totals.units) * 100)}% of stock` : undefined} />
            <Stat label="Unsold inventory" value={moneyShort(totals.value, cur)} sub="available + on hold, at list price" />
          </Stats>

          {rows.length === 0 ? (
            <div className="border border-line bg-surface">
              <Empty icon={Building} title="No projects yet" body="Add your first project, then generate its towers and units." action={<Button icon={Plus} onClick={() => setCreating(true)}>New project</Button>} />
            </div>
          ) : (
            <div className="grid gap-px border border-line bg-line md:grid-cols-2 2xl:grid-cols-3">
              {rows.map((p, i) => (
                <Link key={p.id} href={`/properties/${p.id}`} className="group flex flex-col bg-surface p-5 transition-colors hover:bg-surface-2 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <span className="label text-accent-ink">({String(i + 1).padStart(2, "0")})</span>
                    <Badge tone={tone(PROJECT_STATUSES, p.status)}>{label(PROJECT_STATUSES, p.status)}</Badge>
                  </div>
                  <h2 className="font-display mt-5 text-[1.7rem] leading-tight group-hover:text-accent-ink">{p.name}</h2>
                  <p className="mt-1 text-sm text-ink-3">
                    {label(PROJECT_TYPES, p.type)} · {[p.locality, p.city].filter(Boolean).join(", ") || "Location not set"}
                  </p>
                  <div className="mt-6">
                    <StackBar
                      segments={[
                        { label: "Available", value: p.units.available, color: SERIES[0] },
                        { label: "Booked", value: p.units.booked, color: SERIES[1] },
                        { label: "Sold", value: p.units.sold, color: SERIES[2] },
                        { label: "Hold", value: p.units.hold + p.units.blocked, color: SERIES[3] },
                      ]}
                    />
                    <Legend
                      className="mt-2.5"
                      items={[
                        { label: "Available", value: p.units.available, color: SERIES[0] },
                        { label: "Booked", value: p.units.booked, color: SERIES[1] },
                        { label: "Sold", value: p.units.sold, color: SERIES[2] },
                        { label: "Hold", value: p.units.hold + p.units.blocked, color: SERIES[3] },
                      ]}
                    />
                  </div>
                  <div className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
                    <div>
                      <Label>Units</Label>
                      <p className="mt-1 tabular">{p.units.total}</p>
                    </div>
                    <div>
                      <Label>From</Label>
                      <p className="mt-1 tabular">{p.minPrice ? moneyShort(p.minPrice, cur) : "—"}</p>
                    </div>
                    <div>
                      <Label>Possession</Label>
                      <p className="mt-1">{p.possessionDate ? date(p.possessionDate, { month: "short", year: "numeric" }) : "—"}</p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
      <ProjectForm open={creating} onClose={() => setCreating(false)} onSaved={(row) => router.push(`/properties/${row.id}`)} />
    </>
  );
}
