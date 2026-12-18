"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Car, Plus, Trash2 } from "lucide-react";
import { api, formValues, useAction } from "@/lib/api";
import { money, moneyShort } from "@/lib/format";
import { PARKING_STATUSES, PARKING_TYPES, label, levelName, tone } from "@/lib/realestate";
import { Badge, Button, Confirm, Empty, Field, FormGrid, Input, Label, Panel, Select, cx } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { SERIES } from "@/components/charts";
import { useToast } from "@/components/toast";

const INV = ["/projects", "/parking", "/bookings", "/dashboard"];
// Same colours as the 3D view: available = slot 1, allotted = slot 2, blocked = neutral.
export const PARKING_COLOR = { available: SERIES[0], allotted: SERIES[1], blocked: "var(--c0)" };

function levelOptions(basements, podium) {
  const out = [];
  for (let b = Math.max(basements, 1) + 1; b >= 1; b--) out.push(-b);
  out.push(0);
  for (let p = 1; p <= Math.max(podium - 1, 1); p++) out.push(p);
  return out.filter((l) => l >= -5);
}

export function ParkingBulkForm({ project, basements = 0, podium = 0, onClose }) {
  const toast = useToast();
  const save = useAction((body) => api.post(`/projects/${project.id}/parking/bulk`, body), {
    invalidate: INV,
    onSuccess: (r) => (toast(`${r.created} slots added · ${r.from} to ${r.to}`), onClose()),
  });
  return (
    <FormModal open onClose={onClose} title="Add parking slots" index={3} width={560} submitLabel="Add slots" pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
      <p className="text-sm text-ink-3">Slots are numbered per level (B1-01, B1-02 … G-01 …), continuing after any that already exist. Adding slots to a new basement adds that basement to the 3D view.</p>
      <FormGrid>
        <Field label="Level" required>
          <Select name="level" defaultValue={basements ? -1 : 0}>
            {levelOptions(basements, podium).map((l) => (
              <option key={l} value={l}>
                {levelName(l)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Number of slots" required>
          <Input name="count" type="number" min={1} max={500} defaultValue={20} required />
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue="covered">
            {PARKING_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Price per slot (₹)" hint="0 if parking is included with the flat">
          <Input name="price" inputMode="numeric" placeholder="3,50,000" />
        </Field>
      </FormGrid>
    </FormModal>
  );
}

function SlotModal({ slot, canEdit, onClose }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const save = useAction((body) => api.patch(`/parking/${slot.id}`, body), { invalidate: INV, onSuccess: () => (toast("Slot updated"), onClose()) });
  const remove = useAction(() => api.del(`/parking/${slot.id}`), { invalidate: INV, onSuccess: () => (toast("Slot deleted"), onClose()), onError: (e) => toast(e.message, "bad") });
  const allotted = slot.status === "allotted";
  return (
    <>
      <FormModal
        open
        onClose={onClose}
        title={`Parking ${slot.code}`}
        width={480}
        submitLabel="Save"
        pending={save.isPending}
        error={save.error}
        onSubmit={(e) => {
          e.preventDefault();
          const v = formValues(e.currentTarget);
          if (allotted) delete v.status;
          save.mutate(v);
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={tone(PARKING_STATUSES, slot.status)}>{label(PARKING_STATUSES, slot.status)}</Badge>
          <span className="text-sm text-ink-3">{levelName(slot.level)}</span>
          {allotted && slot.bookingId && (
            <Link href={`/bookings/${slot.bookingId}`} className="text-sm text-accent-ink hover:underline">
              {slot.bookingNo ?? "Open booking"} →
            </Link>
          )}
        </div>
        <FormGrid>
          <Field label="Type">
            <Select name="type" defaultValue={slot.type} disabled={!canEdit}>
              {PARKING_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Price (₹)">
            <Input name="price" inputMode="numeric" defaultValue={slot.price || ""} disabled={!canEdit} />
          </Field>
          {!allotted && (
            <Field label="Status" hint="Allot slots from a booking">
              <Select name="status" defaultValue={slot.status} disabled={!canEdit}>
                <option value="available">Available</option>
                <option value="blocked">Blocked</option>
              </Select>
            </Field>
          )}
        </FormGrid>
        {canEdit && !allotted && (
          <button type="button" onClick={() => setConfirm(true)} className="label inline-flex items-center gap-1.5 text-ink-3 hover:text-bad">
            <Trash2 size={12} /> Delete slot
          </button>
        )}
      </FormModal>
      <Confirm open={confirm} onClose={() => setConfirm(false)} onConfirm={() => remove.mutate()} loading={remove.isPending} danger title={`Delete ${slot.code}?`} body="The slot is removed from the project." confirmLabel="Delete" />
    </>
  );
}

/** Project page panel: parking by level, as a grid of bays coloured by status. */
export function ParkingPanel({ index, project, parking, basements, podium, canEdit, selected, onSelect }) {
  const [adding, setAdding] = useState(false);
  const levels = useMemo(() => {
    const map = new Map();
    for (const s of parking) {
      if (!map.has(s.level)) map.set(s.level, []);
      map.get(s.level).push(s);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [parking]);
  const count = (st) => parking.filter((s) => s.status === st).length;
  const freeValue = parking.filter((s) => s.status === "available").reduce((sum, s) => sum + s.price, 0);

  return (
    <Panel
      index={index}
      title={`Parking · ${parking.length} slots`}
      flush
      action={
        canEdit && (
          <button onClick={() => setAdding(true)} className="label inline-flex items-center gap-1 text-ink-3 hover:text-ink">
            <Plus size={12} /> Add slots
          </button>
        )
      }
    >
      {parking.length === 0 ? (
        <Empty icon={Car} title="No parking yet" body="Add cellar, stilt or podium parking slots, then allot them with bookings." action={canEdit && <Button icon={Plus} onClick={() => setAdding(true)}>Add parking slots</Button>} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {PARKING_STATUSES.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5 text-xs text-ink-2">
                  <span className="h-2 w-2" style={{ background: PARKING_COLOR[s.key] }} aria-hidden />
                  {s.label} <span className="tabular text-ink">{count(s.key)}</span>
                </span>
              ))}
            </div>
            {freeValue > 0 && <span className="text-xs text-ink-3">{moneyShort(freeValue)} of unsold parking</span>}
          </div>
          <div className="space-y-5 p-4">
            {levels.map(([level, slots]) => (
              <div key={level}>
                <div className="mb-2 flex items-baseline justify-between">
                  <Label>{levelName(level)}</Label>
                  <span className="font-mono text-xs text-ink-3">
                    {slots.filter((s) => s.status === "available").length}/{slots.length} free
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {slots.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelect(s)}
                      title={`${s.code} · ${label(PARKING_TYPES, s.type)} · ${s.price ? money(s.price) + " · " : ""}${label(PARKING_STATUSES, s.status)}${s.bookingNo ? ` · ${s.bookingNo}` : ""}`}
                      className={cx("relative h-9 w-14 border border-line pl-1.5 text-left font-mono text-[0.62rem] transition-colors hover:border-ink-3", selected === s.id && "ring-1 ring-accent")}
                      style={{ background: `color-mix(in oklab, ${PARKING_COLOR[s.status]} 16%, var(--surface))` }}
                    >
                      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: PARKING_COLOR[s.status] }} aria-hidden />
                      {s.code.split("-")[1]}
                      {s.type === "ev" && <span className="block text-[0.55rem] text-ink-3">EV</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {adding && <ParkingBulkForm project={project} basements={basements} podium={podium} onClose={() => setAdding(false)} />}
    </Panel>
  );
}

export function SlotSheet({ slot, canEdit, onClose }) {
  return slot ? <SlotModal slot={slot} canEdit={canEdit} onClose={onClose} /> : null;
}

/** Booking: the slots allotted to it, release one, or allot more from the project's free slots. */
export function BookingParking({ booking, canEdit, free }) {
  const toast = useToast();
  const [pick, setPick] = useState("");
  const allot = useAction((ids) => api.post(`/bookings/${booking.id}/parking`, { parkingIds: ids }), {
    invalidate: INV,
    onSuccess: () => (toast("Parking allotted"), setPick("")),
    onError: (e) => toast(e.message, "bad"),
  });
  const release = useAction((id) => api.del(`/bookings/${booking.id}/parking/${id}`), { invalidate: INV, onSuccess: () => toast("Parking released"), onError: (e) => toast(e.message, "bad") });
  const live = booking.status !== "cancelled";
  return (
    <div className="space-y-3">
      {booking.parking.length === 0 ? (
        <p className="text-sm text-ink-3">No parking allotted.</p>
      ) : (
        booking.parking.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 border-b border-line pb-2.5 text-sm last:border-b-0">
            <div className="flex items-center gap-2.5">
              <Car size={14} className="text-ink-3" />
              <span className="font-mono">{s.code}</span>
              <span className="text-xs text-ink-3">
                {levelName(s.level)} · {label(PARKING_TYPES, s.type)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="tabular text-xs">{s.price ? money(s.price) : "Included"}</span>
              {canEdit && live && (
                <button onClick={() => release.mutate(s.id)} className="text-xs text-ink-3 hover:text-bad">
                  Release
                </button>
              )}
            </div>
          </div>
        ))
      )}
      {canEdit && live && free?.length > 0 && (
        <div className="flex gap-2 pt-1">
          <Select value={pick} onChange={(e) => setPick(e.target.value)} placeholder="Allot a free slot…" className="h-9 text-xs">
            {free.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {levelName(s.level)} · {label(PARKING_TYPES, s.type)}
                {s.price ? ` · ${money(s.price)}` : ""}
              </option>
            ))}
          </Select>
          <Button size="sm" disabled={!pick} loading={allot.isPending} onClick={() => allot.mutate([pick])}>
            Allot
          </Button>
        </div>
      )}
      {booking.parking.some((s) => s.price) && <p className="text-xs text-ink-3">Parking prices are part of the agreement value; add an installment if it was charged separately.</p>}
    </div>
  );
}
