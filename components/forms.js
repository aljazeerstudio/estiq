"use client";

import { useState } from "react";
import { api, formValues, useAction } from "@/lib/api";
import { toLocalInput } from "@/lib/format";
import { CONFIGURATIONS, FOLLOW_UP_TYPES, LEAD_SOURCES, LEAD_STATUSES, TEMPERATURES } from "@/lib/realestate";
import { Button, Checkbox, Field, FormError, FormGrid, Input, Modal, Select, Textarea, useInitial } from "@/components/ui";
import { ProjectSelect, RecordPicker, UserSelect } from "@/components/pickers";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

const INVALIDATE = ["/leads", "/dashboard", "/badges", "/follow-ups", "/visits", "/customers", "/search", "/reports", "/whatsapp"];

// Convert datetime-local values to ISO with the browser's timezone.
const iso = (v) => (v ? new Date(v).toISOString() : null);

function FormModal({ open, onClose, title, index, onSubmit, pending, error, submitLabel = "Save", children, width }) {
  return (
    <Modal open={open} onClose={onClose} title={title} index={index} width={width}>
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError error={error} />
        {children}
        <div className="-mx-5 -mb-5 mt-6 flex justify-end gap-2 border-t border-line px-5 py-3.5">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={pending}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- Lead ----------

export function LeadForm({ open, onClose, lead, onSaved }) {
  const toast = useToast();
  const session = useSession();
  const editing = Boolean(lead?.id);
  const save = useAction((body) => (editing ? api.patch(`/leads/${lead.id}`, body) : api.post("/leads", body)), {
    invalidate: INVALIDATE,
    onSuccess: (row) => {
      toast(editing ? "Lead updated" : "Lead added");
      onClose();
      onSaved?.(row);
    },
  });
  const ownOnly = session.scope === "own";

  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={editing ? "Edit lead" : "New lead"}
      index={2}
      width={680}
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        if (v.followUpAt) v.followUpAt = iso(v.followUpAt);
        save.mutate(v);
      }}
    >
      <FormGrid>
        <Field label="Name" required>
          <Input name="name" defaultValue={lead?.name} required autoFocus />
        </Field>
        <Field label="Phone">
          <Input name="phone" type="tel" defaultValue={lead?.phone} placeholder="+91 98450 00000" />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={lead?.email} />
        </Field>
        <Field label="Source">
          <Select name="source" defaultValue={lead?.source ?? ""} placeholder="Unknown">
            {LEAD_SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Interested in">
          <ProjectSelect defaultValue={lead?.projectId} />
        </Field>
        <Field label="Configuration">
          <Select name="configuration" defaultValue={lead?.configuration ?? ""} placeholder="Any">
            {CONFIGURATIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Budget from (₹)">
          <Input name="budgetMin" inputMode="numeric" defaultValue={lead?.budgetMin ?? ""} placeholder="80,00,000" />
        </Field>
        <Field label="Budget up to (₹)">
          <Input name="budgetMax" inputMode="numeric" defaultValue={lead?.budgetMax ?? ""} placeholder="1,20,00,000" />
        </Field>
        <Field label="Preferred location">
          <Input name="preferredLocation" defaultValue={lead?.preferredLocation} />
        </Field>
        <Field label="Temperature">
          <Select name="temperature" defaultValue={lead?.temperature ?? "warm"}>
            {TEMPERATURES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        {editing && (
          <Field label="Status">
            <Select name="status" defaultValue={lead.status}>
              {LEAD_STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {!ownOnly && (
          <Field label="Assigned to">
            <UserSelect defaultValue={lead?.assignedTo} />
          </Field>
        )}
        {!editing && (
          <Field label="First follow-up" hint="Optional. Adds a call to Follow-ups.">
            <Input name="followUpAt" type="datetime-local" />
          </Field>
        )}
      </FormGrid>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={lead?.notes} />
      </Field>
    </FormModal>
  );
}

// ---------- Follow-up ----------

export function FollowUpForm({ open, onClose, lead, customer }) {
  const toast = useToast();
  const session = useSession();
  const save = useAction((body) => api.post("/follow-ups", body), {
    invalidate: INVALIDATE,
    onSuccess: () => {
      toast("Follow-up scheduled");
      onClose();
    },
  });
  const inOneHour = useInitial(() => {
    const d = new Date(Date.now() + 3600e3);
    d.setMinutes(0);
    return d;
  });
  return (
    <FormModal
      open={open}
      onClose={onClose}
      title="Schedule a follow-up"
      index={3}
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        save.mutate({ ...v, dueAt: iso(v.dueAt) });
      }}
    >
      {customer ? (
        <input type="hidden" name="customerId" value={customer.id} />
      ) : lead ? (
        <input type="hidden" name="leadId" value={lead.id} />
      ) : (
        <Field label="Lead" required>
          <RecordPicker kind="leads" name="leadId" />
        </Field>
      )}
      <FormGrid>
        <Field label="Type">
          <Select name="type" defaultValue="call">
            {FOLLOW_UP_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="When" required>
          <Input name="dueAt" type="datetime-local" defaultValue={toLocalInput(inOneHour)} required />
        </Field>
      </FormGrid>
      {session.scope !== "own" && (
        <Field label="Assigned to">
          <UserSelect />
        </Field>
      )}
      <Field label="What to do">
        <Textarea name="notes" placeholder="Share the revised price sheet…" />
      </Field>
    </FormModal>
  );
}

// ---------- Site visit ----------

export function VisitForm({ open, onClose, lead }) {
  const toast = useToast();
  const session = useSession();
  const [picked, setPicked] = useState(lead ?? null);
  const save = useAction((body) => api.post("/visits", body), {
    invalidate: INVALIDATE,
    onSuccess: () => {
      toast("Site visit scheduled");
      onClose();
    },
  });
  const tomorrow = useInitial(() => {
    const d = new Date(Date.now() + 86400e3);
    d.setHours(11, 0, 0, 0);
    return d;
  });
  return (
    <FormModal
      open={open}
      onClose={onClose}
      title="Schedule a site visit"
      index={4}
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        save.mutate({ ...v, scheduledAt: iso(v.scheduledAt) });
      }}
    >
      {lead ? (
        <input type="hidden" name="leadId" value={lead.id} />
      ) : (
        <Field label="Lead" required>
          <RecordPicker kind="leads" name="leadId" onChange={setPicked} />
        </Field>
      )}
      <FormGrid>
        <Field label="Project">
          <ProjectSelect key={picked?.id ?? "none"} defaultValue={picked?.projectId} placeholder="Lead's project" />
        </Field>
        <Field label="Date & time" required>
          <Input name="scheduledAt" type="datetime-local" defaultValue={toLocalInput(tomorrow)} required />
        </Field>
      </FormGrid>
      {session.scope !== "own" && (
        <Field label="Who'll host">
          <UserSelect />
        </Field>
      )}
      <Checkbox name="pickup" label="Arrange a pickup" />
    </FormModal>
  );
}

// ---------- Customer ----------

export function CustomerForm({ open, onClose, customer, onSaved }) {
  const toast = useToast();
  const session = useSession();
  const editing = Boolean(customer?.id);
  const save = useAction((body) => (editing ? api.patch(`/customers/${customer.id}`, body) : api.post("/customers", body)), {
    invalidate: INVALIDATE,
    onSuccess: (row) => {
      toast(editing ? "Customer updated" : "Customer added");
      onClose();
      onSaved?.(row);
    },
  });
  return (
    <FormModal
      open={open}
      onClose={onClose}
      title={editing ? "Edit customer" : "New customer"}
      index={2}
      width={640}
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(formValues(e.currentTarget));
      }}
    >
      <FormGrid>
        <Field label="Name" required>
          <Input name="name" defaultValue={customer?.name} required autoFocus />
        </Field>
        <Field label="Phone">
          <Input name="phone" type="tel" defaultValue={customer?.phone} />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={customer?.email} />
        </Field>
        <Field label="PAN">
          <Input name="pan" defaultValue={customer?.pan} placeholder="ABCDE1234F" className="uppercase" />
        </Field>
        <Field label="City">
          <Input name="city" defaultValue={customer?.city} />
        </Field>
        <Field label="Occupation">
          <Input name="occupation" defaultValue={customer?.occupation} />
        </Field>
        {session.scope !== "own" && (
          <Field label="Relationship manager">
            <UserSelect name="ownerId" defaultValue={customer?.ownerId} />
          </Field>
        )}
      </FormGrid>
      <Field label="Address">
        <Textarea name="address" rows={2} defaultValue={customer?.address} />
      </Field>
      <Field label="Notes">
        <Textarea name="notes" rows={2} defaultValue={customer?.notes} />
      </Field>
    </FormModal>
  );
}

export { FormModal, iso };
