"use client";

import { useState } from "react";
import { api, formValues, useAction } from "@/lib/api";
import { LAYOUTS, resolveLayout } from "@/lib/layouts";
import { CONFIGURATIONS, FACINGS, PROJECT_STATUSES, PROJECT_TYPES, UNIT_STATUSES } from "@/lib/realestate";
import { ChoiceCard, Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { useToast } from "@/components/toast";

const INV = ["/projects", "/units", "/options", "/dashboard", "/reports"];

/** The owner's choice of physical form: drives the 3D view on the project page and dashboard. */
function LayoutFields({ project }) {
  const current = resolveLayout(project, project?.units ?? []);
  const [type, setType] = useState(current.type);
  const towerish = ["highrise", "midrise", "commercial"].includes(type);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3">
        {LAYOUTS.map((l) => (
          <ChoiceCard key={l.key} name="layoutType" value={l.key} checked={type === l.key} onChange={() => setType(l.key)} title={l.label} hint={l.hint} />
        ))}
      </div>
      <FormGrid>
        {towerish ? (
          <Field label={type === "commercial" ? "Retail podium floors" : "Ground / podium floors without flats"} hint="e.g. 1 for stilt parking on the ground floor">
            <Input name="podiumFloors" type="number" min={0} max={10} defaultValue={current.podiumFloors ?? 2} />
          </Field>
        ) : (
          <input type="hidden" name="podiumFloors" value={current.podiumFloors ?? 2} />
        )}
        {!towerish ? (
          <Field label="Units per row" hint="Leave empty to fit automatically">
            <Input name="columns" type="number" min={1} max={60} defaultValue={current.columns ?? ""} />
          </Field>
        ) : (
          <input type="hidden" name="columns" value="" />
        )}
        <Field label="Basement levels (cellars)" hint="Drawn below ground; add their parking under Parking">
          <Input name="basements" type="number" min={0} max={5} defaultValue={current.basements ?? 0} />
        </Field>
      </FormGrid>
    </div>
  );
}

export function ProjectForm({ open, onClose, project, onSaved }) {
  const toast = useToast();
  const editing = Boolean(project?.id);
  const save = useAction((body) => (editing ? api.patch(`/projects/${project.id}`, body) : api.post("/projects", body)), {
    invalidate: INV,
    onSuccess: (row) => {
      toast(editing ? "Project updated" : "Project added");
      onClose();
      onSaved?.(row);
    },
  });
  const submit = (e) => {
    e.preventDefault();
    const { layoutType, podiumFloors, columns, basements, ...v } = formValues(e.currentTarget);
    save.mutate({ ...v, layout: { type: layoutType, podiumFloors, columns, basements } });
  };
  return (
    <FormModal open={open} onClose={onClose} title={editing ? "Edit project" : "New project"} index={3} width={680} pending={save.isPending} error={save.error} onSubmit={submit}>
      <FormGrid>
        <Field label="Project name" required>
          <Input name="name" defaultValue={project?.name} required autoFocus />
        </Field>
        <Field label="Short code" hint="Used on booking numbers and unit labels">
          <Input name="code" defaultValue={project?.code} maxLength={12} />
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue={project?.type ?? "apartments"}>
            {PROJECT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Stage">
          <Select name="status" defaultValue={project?.status ?? "under_construction"}>
            {PROJECT_STATUSES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="City">
          <Input name="city" defaultValue={project?.city} />
        </Field>
        <Field label="Locality">
          <Input name="locality" defaultValue={project?.locality} />
        </Field>
        <Field label="RERA number">
          <Input name="reraNumber" defaultValue={project?.reraNumber} />
        </Field>
        <Field label="Possession">
          <Input name="possessionDate" type="date" defaultValue={project?.possessionDate ?? ""} />
        </Field>
      </FormGrid>
      <Field label="Address">
        <Input name="address" defaultValue={project?.address} />
      </Field>
      <div className="border border-line bg-surface-2 p-4">
        <p className="label mb-3 text-ink-3">
          <span className="text-accent-ink">(3D)</span> How the property is built
        </p>
        <LayoutFields project={project} />
      </div>
      <Field label="Amenities" hint="Comma separated">
        <Input name="amenities" defaultValue={(project?.amenities ?? []).join(", ")} placeholder="Clubhouse, Pool, Gym" />
      </Field>
      <Field label="Description">
        <Textarea name="description" defaultValue={project?.description} />
      </Field>
    </FormModal>
  );
}

export function BulkUnitsForm({ open, onClose, project }) {
  const toast = useToast();
  const save = useAction((body) => api.post(`/projects/${project.id}/units/bulk`, body), {
    invalidate: INV,
    onSuccess: (r) => {
      toast(`${r.created} units added${r.skipped ? ` · ${r.skipped} already existed` : ""}`);
      onClose();
    },
  });
  return (
    <FormModal open={open} onClose={onClose} title="Add units in bulk" index={3} width={620} submitLabel="Generate units" pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
      <p className="text-sm text-ink-3">Creates every unit for the towers and floors below, numbered floor + position (101, 102 … 1204). Ground floor is G01, G02…</p>
      <FormGrid cols={3}>
        <Field label="Towers / blocks" hint="e.g. A, B, C">
          <Input name="towers" placeholder="A, B" />
        </Field>
        <Field label="From floor">
          <Input name="fromFloor" type="number" min={0} defaultValue={1} required />
        </Field>
        <Field label="To floor">
          <Input name="toFloor" type="number" min={0} defaultValue={10} required />
        </Field>
        <Field label="Units per floor">
          <Input name="perFloor" type="number" min={1} defaultValue={4} required />
        </Field>
        <Field label="Configuration">
          <Select name="configuration" placeholder="—">
            {CONFIGURATIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Facing">
          <Select name="facing" placeholder="—">
            {FACINGS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Area (sq ft)">
          <Input name="areaSqft" type="number" min={0} placeholder="1250" />
        </Field>
        <Field label="Rate / sq ft (₹)">
          <Input name="ratePerSqft" inputMode="numeric" placeholder="7500" />
        </Field>
      </FormGrid>
    </FormModal>
  );
}

export function UnitForm({ open, onClose, project, unit }) {
  const toast = useToast();
  const editing = Boolean(unit?.id);
  const save = useAction((body) => (editing ? api.patch(`/units/${unit.id}`, body) : api.post(`/projects/${project.id}/units`, body)), {
    invalidate: INV,
    onSuccess: () => {
      toast(editing ? "Unit updated" : "Unit added");
      onClose();
    },
  });
  const locked = editing && ["booked", "sold"].includes(unit.status);
  return (
    <FormModal open={open} onClose={onClose} title={editing ? `Unit ${unit.tower ? unit.tower + "-" : ""}${unit.unitNo}` : "Add a unit"} index={3} width={620} pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
      <FormGrid cols={3}>
        <Field label="Tower">
          <Input name="tower" defaultValue={unit?.tower} />
        </Field>
        <Field label="Unit no." required>
          <Input name="unitNo" defaultValue={unit?.unitNo} required />
        </Field>
        <Field label="Floor">
          <Input name="floor" type="number" defaultValue={unit?.floor ?? 0} />
        </Field>
        <Field label="Configuration">
          <Select name="configuration" defaultValue={unit?.configuration ?? ""} placeholder="—">
            {CONFIGURATIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Area (sq ft)">
          <Input name="areaSqft" type="number" defaultValue={unit?.areaSqft ?? ""} />
        </Field>
        <Field label="Facing">
          <Select name="facing" defaultValue={unit?.facing ?? ""} placeholder="—">
            {FACINGS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Price (₹)">
          <Input name="price" inputMode="numeric" defaultValue={unit?.price ?? ""} />
        </Field>
        <Field label="Status" hint={locked ? "Change it from the booking" : undefined}>
          <Select name="status" defaultValue={unit?.status ?? "available"} disabled={locked}>
            {UNIT_STATUSES.filter((s) => locked || !["booked", "sold"].includes(s.key)).map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>
    </FormModal>
  );
}
