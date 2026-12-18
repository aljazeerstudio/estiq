"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Box, Grid3x3, IndianRupee, LayoutList, Pencil, Plus, Rows3, Trash2 } from "lucide-react";
import { LAYOUTS, resolveLayout } from "@/lib/layouts";
import { api, useAction, useApi } from "@/lib/api";
import { date, money, moneyShort, num } from "@/lib/format";
import { PROJECT_STATUSES, PROJECT_TYPES, UNIT_STATUSES, label, tone } from "@/lib/realestate";
import { Legend, SERIES } from "@/components/charts";
import { Badge, Button, Confirm, Empty, ErrorState, Label, Loading, Modal, Panel, Select, Stat, Stats, Table, Td, Th, Tr, cx } from "@/components/ui";
import { BulkUnitsForm, ProjectForm, UnitForm } from "@/components/project-form";
import { ParkingPanel, SlotSheet } from "@/components/parking";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

// three.js only loads in the browser, and only on pages that show a 3D view.
const PropertyScene = dynamic(() => import("@/components/property-scene").then((m) => m.PropertyScene), {
  ssr: false,
  loading: () => <div className="flex h-[560px] items-center justify-center"><span className="label text-ink-3">Building the 3D view…</span></div>,
});

// Unit status → series slot. Same order everywhere (dashboard, properties).
const COLOR = { available: SERIES[0], booked: SERIES[1], sold: SERIES[2], hold: SERIES[3], blocked: "var(--c0)" };

function UnitCell({ unit, onClick }) {
  const c = COLOR[unit.status];
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${unit.tower ? unit.tower + "-" : ""}${unit.unitNo} · ${unit.configuration ?? ""} · ${label(UNIT_STATUSES, unit.status)}`}
      className="group relative flex h-14 min-w-[76px] flex-col justify-between border border-line bg-surface px-2 py-1.5 text-left transition-colors hover:border-ink-3"
      style={{ background: `color-mix(in oklab, ${c} 14%, var(--surface))` }}
    >
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: c }} aria-hidden />
      <span className="pl-1 font-mono text-[0.72rem] leading-none">{unit.unitNo}</span>
      <span className="truncate pl-1 text-[0.65rem] leading-none text-ink-3">{unit.configuration ?? "—"}</span>
    </button>
  );
}

export default function ProjectPage() {
  const { id } = useParams();
  const router = useRouter();
  const session = useSession();
  const toast = useToast();
  const { data: p, error, refetch, isLoading } = useApi(`/projects/${id}`);
  const [view, setView] = useState("3d");
  const [statusFilter, setStatusFilter] = useState("");
  const [floor, setFloor] = useState(null);
  const [modal, setModal] = useState(null);
  const [unit, setUnit] = useState(null);
  const [slot, setSlot] = useState(null);
  // The 3D view and the parking grid both hand back either a unit or a parking slot.
  const select = (item) => (item?.isParking ? setSlot(item) : setUnit(item));
  const canEdit = session.can("properties", "manage");
  const cur = session.currency;
  const remove = useAction(() => api.del(`/projects/${id}`), {
    invalidate: ["/projects", "/options"],
    onSuccess: () => (toast("Project deleted"), router.replace("/properties")),
    onError: (e) => toast(e.message, "bad"),
  });

  const units = useMemo(() => (p?.units ?? []).filter((u) => !statusFilter || u.status === statusFilter), [p, statusFilter]);
  const towers = useMemo(() => {
    const map = new Map();
    for (const u of units) {
      if (!map.has(u.tower)) map.set(u.tower, new Map());
      const floors = map.get(u.tower);
      if (!floors.has(u.floor)) floors.set(u.floor, []);
      floors.get(u.floor).push(u);
    }
    return [...map.entries()].map(([tower, floors]) => ({ tower, floors: [...floors.entries()].sort((a, b) => b[0] - a[0]) }));
  }, [units]);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} retry={refetch} />;

  const layout = resolveLayout(p, p.units);
  const towerish = ["highrise", "midrise", "commercial"].includes(layout.type);
  // Levels the slider can isolate: basements, parking levels and (for towers) every floor with flats.
  const floors = [
    ...new Set([
      ...Array.from({ length: layout.basements ?? 0 }, (_, i) => -(i + 1)),
      ...p.parking.map((s) => s.level),
      ...(towerish ? p.units.map((u) => u.floor) : []),
    ]),
  ].sort((a, b) => a - b);
  const levelLabel = (f) => (f < 0 ? `Cellar B${-f}` : f === 0 ? "Ground" : towerish && p.units.some((u) => u.floor === f) ? `Floor ${f}` : `Deck P${f}`);
  const count = (s) => p.units.filter((u) => u.status === s).length;
  const unsold = p.units.filter((u) => ["available", "hold"].includes(u.status)).reduce((s, u) => s + u.price, 0);
  const soldValue = p.units.filter((u) => ["booked", "sold"].includes(u.status)).reduce((s, u) => s + u.price, 0);

  return (
    <>
      <Link href="/properties" className="label mb-5 inline-flex items-center gap-1.5 text-ink-3 hover:text-ink">
        <ArrowLeft size={13} /> Properties
      </Link>
      <header className="mb-6 flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={tone(PROJECT_STATUSES, p.status)}>{label(PROJECT_STATUSES, p.status)}</Badge>
            <Badge dot={false}>{label(PROJECT_TYPES, p.type)}</Badge>
          </div>
          <h1 className="reveal font-display mt-4 text-[clamp(2rem,4.4vw,3.8rem)] leading-[0.95]">
            <span>{p.name}</span>
          </h1>
          <p className="mt-2 text-sm text-ink-3">
            {[p.locality, p.city].filter(Boolean).join(", ")}
            {p.reraNumber && <> · RERA {p.reraNumber}</>}
            {p.possessionDate && <> · possession {date(p.possessionDate, { month: "short", year: "numeric" })}</>}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button icon={Pencil} onClick={() => setModal("edit")}>
              Edit
            </Button>
            <Button icon={Plus} onClick={() => setModal("unit")}>
              Add unit
            </Button>
            <Button variant="primary" icon={Rows3} onClick={() => setModal("bulk")}>
              Add units in bulk
            </Button>
          </div>
        )}
      </header>

      <Stats className="mb-6">
        <Stat label="Units" value={num(p.units.length)} sub={`${p.openLeads} open leads interested`} />
        <Stat label="Available" value={num(count("available"))} sub={`${count("hold")} on hold`} />
        <Stat label="Booked + sold" value={num(count("booked") + count("sold"))} sub={p.units.length ? `${Math.round(((count("booked") + count("sold")) / p.units.length) * 100)}% sell-through` : undefined} />
        <Stat label="Unsold value" value={moneyShort(unsold, cur)} sub={`${moneyShort(soldValue, cur)} sold at list`} />
      </Stats>

      <Panel
        index={1}
        title="Inventory"
        flush
        action={
          <div className="flex items-center gap-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="All statuses" className="h-8 w-auto min-w-36 text-xs" aria-label="Filter by status">
              {UNIT_STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
            <div className="flex border border-line">
              <button onClick={() => setView("3d")} aria-label="3D view" title="3D view" className={cx("p-1.5", view === "3d" ? "bg-surface-3 text-ink" : "text-ink-3")}>
                <Box size={15} />
              </button>
              <button onClick={() => setView("grid")} aria-label="Grid view" title="Floor grid" className={cx("p-1.5", view === "grid" ? "bg-surface-3 text-ink" : "text-ink-3")}>
                <Grid3x3 size={15} />
              </button>
              <button onClick={() => setView("list")} aria-label="List view" className={cx("p-1.5", view === "list" ? "bg-surface-3 text-ink" : "text-ink-3")}>
                <LayoutList size={15} />
              </button>
            </div>
          </div>
        }
      >
        <div className="border-b border-line px-4 py-3">
          <Legend
            items={UNIT_STATUSES.map((s) => ({ label: s.label, value: count(s.key), color: COLOR[s.key] }))}
          />
        </div>
        {p.units.length === 0 ? (
          <Empty title="No units yet" body="Generate towers, floors and units in one go." action={canEdit && <Button icon={Rows3} onClick={() => setModal("bulk")}>Add units in bulk</Button>} />
        ) : view === "3d" ? (
          <div className="relative bg-bg">
            <PropertyScene units={units} parking={p.parking} project={p} floor={floor} onSelect={select} height={560} />
            <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-1">
              <span className="label text-ink-3">
                <span className="text-accent-ink">(3D)</span> {LAYOUTS.find((l) => l.key === layout.type)?.label}
              </span>
              <span className="text-xs text-ink-3">Drag to orbit · scroll to zoom · click a unit</span>
            </div>
            {canEdit && (
              <button onClick={() => setModal("edit")} className="label absolute right-4 top-4 border border-line bg-surface px-2.5 py-1.5 text-ink-3 hover:text-ink">
                Change layout
              </button>
            )}
            {floors.length > 1 && (
              <div className="absolute inset-x-4 bottom-4 flex items-center gap-3 border border-line bg-surface/90 px-3 py-2 backdrop-blur">
                <span className="label shrink-0 text-ink-3">Floor</span>
                <input
                  type="range"
                  min={0}
                  max={floors.length}
                  value={floor === null ? 0 : floors.indexOf(floor) + 1}
                  onChange={(e) => setFloor(Number(e.target.value) === 0 ? null : floors[Number(e.target.value) - 1])}
                  className="flex-1 accent-[var(--accent)]"
                  aria-label="Isolate a floor"
                />
                <span className="w-24 shrink-0 text-right font-mono text-xs">{floor === null ? "All levels" : levelLabel(floor)}</span>
              </div>
            )}
          </div>
        ) : view === "grid" ? (
          <div className="space-y-8 overflow-x-auto p-4">
            {towers.map((t) => (
              <div key={t.tower || "_"}>
                <p className="label mb-3 text-ink-3">{t.tower ? `Tower ${t.tower}` : "Units"}</p>
                <div className="space-y-1.5">
                  {t.floors.map(([floor, list]) => (
                    <div key={floor} className="flex items-stretch gap-1.5">
                      <span className="flex w-10 shrink-0 items-center justify-end pr-2 font-mono text-[0.7rem] text-ink-3">{floor === 0 ? "G" : floor}</span>
                      {list.map((u) => (
                        <UnitCell key={u.id} unit={u} onClick={() => setUnit(u)} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Unit</Th>
                <Th>Floor</Th>
                <Th>Configuration</Th>
                <Th align="right">Area</Th>
                <Th>Facing</Th>
                <Th align="right">Price</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <Tr key={u.id} onClick={() => setUnit(u)}>
                  <Td className="font-mono">
                    {u.tower ? `${u.tower}-` : ""}
                    {u.unitNo}
                  </Td>
                  <Td>{u.floor === 0 ? "G" : u.floor}</Td>
                  <Td>{u.configuration ?? "—"}</Td>
                  <Td align="right">{u.areaSqft ? `${num(u.areaSqft)} sq ft` : "—"}</Td>
                  <Td>{u.facing ?? "—"}</Td>
                  <Td align="right">{money(u.price, cur)}</Td>
                  <Td>
                    <Badge tone={tone(UNIT_STATUSES, u.status)}>{label(UNIT_STATUSES, u.status)}</Badge>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <div className="mt-6">
        <ParkingPanel index={2} project={p} parking={p.parking} basements={layout.basements ?? 0} podium={layout.podiumFloors ?? 0} canEdit={canEdit} selected={slot?.id} onSelect={setSlot} />
      </div>

      {(p.description || p.amenities?.length > 0) && (
        <Panel index={3} title="About" className="mt-6">
          {p.description && <p className="max-w-3xl text-sm leading-relaxed text-ink-2">{p.description}</p>}
          {p.amenities?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {p.amenities.map((a) => (
                <span key={a} className="border border-line px-2 py-1 text-xs text-ink-2">
                  {a}
                </span>
              ))}
            </div>
          )}
        </Panel>
      )}

      {canEdit && (
        <button onClick={() => setModal("delete")} className="label mt-6 inline-flex items-center gap-1.5 text-ink-3 hover:text-bad">
          <Trash2 size={12} /> Delete project
        </button>
      )}

      {/* Unit sheet */}
      <Modal
        open={Boolean(unit) && modal !== "editUnit"}
        onClose={() => setUnit(null)}
        title={unit ? `Unit ${unit.tower ? unit.tower + "-" : ""}${unit.unitNo}` : ""}
        width={460}
        footer={
          unit && (
            <>
              {canEdit && (
                <Button icon={Pencil} onClick={() => setModal("editUnit")}>
                  Edit
                </Button>
              )}
              {["available", "hold"].includes(unit.status) && session.can("bookings", "manage") && (
                <Link href={`/bookings?new=1&unit=${unit.id}`}>
                  <Button variant="primary" icon={IndianRupee}>
                    Book this unit
                  </Button>
                </Link>
              )}
            </>
          )
        }
      >
        {unit && (
          <div>
            <Badge tone={tone(UNIT_STATUSES, unit.status)}>{label(UNIT_STATUSES, unit.status)}</Badge>
            <p className="font-display tabular mt-4 text-4xl">{money(unit.price, cur)}</p>
            {unit.areaSqft > 0 && <p className="mt-1 text-sm text-ink-3">{money(Math.round(unit.price / unit.areaSqft), cur)} per sq ft</p>}
            <div className="mt-5 grid grid-cols-2 gap-px border border-line bg-line">
              {[
                ["Configuration", unit.configuration],
                ["Area", unit.areaSqft ? `${num(unit.areaSqft)} sq ft` : null],
                ["Floor", unit.floor === 0 ? "Ground" : unit.floor],
                ["Facing", unit.facing],
              ].map(([k, v]) => (
                <div key={k} className="bg-surface p-3">
                  <Label>{k}</Label>
                  <p className="mt-1 text-sm">{v ?? "—"}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <SlotSheet slot={slot} canEdit={canEdit} onClose={() => setSlot(null)} />
      <ProjectForm open={modal === "edit"} onClose={() => setModal(null)} project={p} />
      <BulkUnitsForm open={modal === "bulk"} onClose={() => setModal(null)} project={p} />
      <UnitForm open={modal === "unit"} onClose={() => setModal(null)} project={p} />
      {unit && (
        <UnitForm
          open={modal === "editUnit"}
          onClose={() => {
            setModal(null);
            setUnit(null);
          }}
          project={p}
          unit={unit}
        />
      )}
      <Confirm open={modal === "delete"} onClose={() => setModal(null)} onConfirm={() => remove.mutate()} loading={remove.isPending} danger title={`Delete ${p.name}?`} body="All its units go with it. Projects with bookings can't be deleted." confirmLabel="Delete project" />
    </>
  );
}
