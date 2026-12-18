"use client";

import { useMemo, useState } from "react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { date, money, moneyShort, today } from "@/lib/format";
import { PARKING_TYPES, label } from "@/lib/realestate";
import { Field, FormGrid, Input, Label, Select, Textarea, cx } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { RecordPicker, UserSelect, useOptions } from "@/components/pickers";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

const INV = ["/bookings", "/units", "/projects", "/dashboard", "/customers", "/leads", "/reports"];

function addMonths(ymd, m) {
  const d = new Date(`${ymd}T00:00:00`);
  d.setMonth(d.getMonth() + m);
  return d;
}

export function BookingForm({ open, onClose, preset = {}, onSaved }) {
  const toast = useToast();
  const session = useSession();
  const { projects } = useOptions();
  const { data: meta } = useApi(open ? "/bookings/meta" : null);
  const [projectId, setProjectId] = useState("");
  const [unitId, setUnitId] = useState(preset.unitId ?? "");
  const [value, setValue] = useState("");
  const [discount, setDiscount] = useState("");
  const [plan, setPlan] = useState("clp");
  const [bookedOn, setBookedOn] = useState(today());
  const { data: units } = useApi(open ? `/units?status=available${projectId ? `&project=${projectId}` : ""}` : null);
  const { data: held } = useApi(open ? `/units?status=hold${projectId ? `&project=${projectId}` : ""}` : null);
  const choices = useMemo(() => [...(units ?? []), ...(held ?? [])], [units, held]);
  const unit = choices.find((u) => u.id === unitId);
  const { data: freeParking } = useApi(open && unit ? `/parking?project=${unit.projectId}&status=available` : null);
  const [parkingIds, setParkingIds] = useState([]);
  // Ticking a slot adds its price to the agreement value; unticking takes it off again.
  const toggleParking = (slot) => {
    const on = parkingIds.includes(slot.id);
    setParkingIds((ids) => (on ? ids.filter((x) => x !== slot.id) : [...ids, slot.id]));
    if (slot.price) setValue((v) => String(Math.max(0, (Number(String(v).replace(/[,\s]/g, "")) || 0) + (on ? -slot.price : slot.price))));
  };

  // A unit picked elsewhere (?unit=) selects its project and price once the unit list arrives.
  const [seeded, setSeeded] = useState(!preset.unitId);
  if (!seeded && choices.length) {
    const u = choices.find((x) => x.id === preset.unitId);
    setSeeded(true);
    if (u) {
      setProjectId(u.projectId);
      setUnitId(u.id);
      setValue(String(u.price));
    }
  }

  const save = useAction((body) => api.post("/bookings", body), {
    invalidate: INV,
    onSuccess: (row) => {
      toast(`Booking ${row.bookingNo} created`);
      onClose();
      onSaved?.(row);
    },
  });

  const agreement = Number(String(value).replace(/[,\s]/g, "")) || 0;
  const steps = meta?.plans.find((p) => p.key === plan)?.steps ?? [];

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title="New booking"
      index={3}
      width={760}
      submitLabel="Create booking"
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ ...formValues(e.currentTarget), unitId, parkingIds, leadId: preset.leadId ?? null });
      }}
    >
      {preset.customerId ? (
        <input type="hidden" name="customerId" value={preset.customerId} />
      ) : (
        <Field label="Customer" required hint="Convert a lead first, or add the buyer under Customers.">
          <RecordPicker kind="customers" name="customerId" placeholder="Search customers…" />
        </Field>
      )}
      <FormGrid>
        <Field label="Project">
          <Select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setUnitId("");
            }}
            placeholder="All projects"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Unit" required>
          <Select
            value={unitId}
            onChange={(e) => {
              setUnitId(e.target.value);
              setParkingIds([]);
              const u = choices.find((x) => x.id === e.target.value);
              if (u) setValue(String(u.price));
            }}
            placeholder={choices.length ? "Pick an available unit" : "No units available"}
            required
          >
            {choices.map((u) => (
              <option key={u.id} value={u.id}>
                {projectId ? "" : `${u.project} · `}
                {u.tower ? `${u.tower}-` : ""}
                {u.unitNo} · {u.configuration ?? "—"} · {money(u.price)}
                {u.status === "hold" ? " (on hold)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Agreement value (₹)" required hint={unit && agreement && agreement !== unit.price ? `Unit list price ${money(unit.price)}${parkingIds.length ? ` + ${parkingIds.length} parking` : ""}` : undefined}>
          <Input name="agreementValue" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} required />
        </Field>
        <Field label="Discount given (₹)">
          <Input name="discount" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Booking date" required>
          <Input name="bookingDate" type="date" value={bookedOn} onChange={(e) => setBookedOn(e.target.value)} required />
        </Field>
        <Field label="Payment plan">
          <Select name="paymentPlan" value={plan} onChange={(e) => setPlan(e.target.value)}>
            {meta?.plans.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
            <option value="none">No schedule (add installments later)</option>
          </Select>
        </Field>
      </FormGrid>

      {unit && freeParking && (
        <div className="border border-line">
          <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3 py-2">
            <Label>Parking</Label>
            <span className="font-mono text-xs text-ink-3">{freeParking.length ? `${parkingIds.length} of ${freeParking.length} free slots picked` : "No free slots in this project"}</span>
          </div>
          {freeParking.length > 0 && (
            <div className="grid max-h-40 grid-cols-2 gap-px overflow-y-auto bg-line sm:grid-cols-3">
              {freeParking.map((s) => {
                const on = parkingIds.includes(s.id);
                return (
                  <label key={s.id} className={cx("flex cursor-pointer items-center gap-2 px-3 py-2 text-xs", on ? "bg-accent-soft shadow-[inset_0_0_0_1px_var(--accent)]" : "bg-surface hover:bg-surface-2")}>
                    <input type="checkbox" checked={on} onChange={() => toggleParking(s)} className="h-3.5 w-3.5 accent-[var(--accent)]" />
                    <span className="font-mono">{s.code}</span>
                    <span className="truncate text-ink-3">
                      {label(PARKING_TYPES, s.type)}
                      {s.price ? ` · ${moneyShort(s.price)}` : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {plan !== "none" && agreement > 0 && steps.length > 0 && (
        <div className="border border-line">
          <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3 py-2">
            <Label>Schedule preview</Label>
            <span className="font-mono text-xs text-ink-3">{steps.length} installments</span>
          </div>
          <ul className="max-h-44 overflow-y-auto">
            {steps.map((s) => (
              <li key={s.label} className="grid grid-cols-[1fr_auto_auto] gap-4 border-b border-line px-3 py-1.5 text-xs last:border-b-0">
                <span>{s.label}</span>
                <span className="text-ink-3">{date(addMonths(bookedOn || today(), s.months), { month: "short", year: "numeric" })}</span>
                <span className="w-28 text-right tabular">
                  {money(Math.round((agreement * s.pct) / 100))} <span className="text-ink-3">· {s.pct}%</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <FormGrid cols={3}>
        <Field label="Booking amount received (₹)">
          <Input name="bookingAmountPaid" inputMode="numeric" placeholder="0" />
        </Field>
        <Field label="Mode">
          <Select name="bookingAmountMode" placeholder="—">
            {meta?.modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reference / UTR">
          <Input name="bookingAmountRef" />
        </Field>
      </FormGrid>
      {session.scope !== "own" && (
        <Field label="Salesperson">
          <UserSelect name="salespersonId" />
        </Field>
      )}
      <Field label="Notes">
        <Textarea name="notes" rows={2} />
      </Field>
    </FormModal>
  );
}
