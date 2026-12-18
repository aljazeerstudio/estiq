"use client";

import { useState } from "react";
import { Lock, Network, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { planFor } from "@/lib/plans";
import { Badge, Button, Confirm, Empty, ErrorState, Field, FormGrid, Input, Label, Loading, PageHeader, Panel, Select, Tabs, Textarea, cx } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

const INV = ["/roles", "/departments", "/options", "/employees"];
const LEVEL_LABEL = { none: "—", view: "View", manage: "Manage" };

function RoleForm({ role, modules, onClose }) {
  const toast = useToast();
  const editing = Boolean(role?.id);
  const [perms, setPerms] = useState(() => Object.fromEntries(modules.map((m) => [m.key, role?.permissions?.[m.key] ?? "none"])));
  const save = useAction((body) => (editing ? api.patch(`/roles/${role.id}`, body) : api.post("/roles", body)), {
    invalidate: INV,
    onSuccess: () => (toast(editing ? "Role saved" : "Role added"), onClose()),
  });
  return (
    <FormModal
      open
      onClose={onClose}
      title={editing ? `Edit ${role.name}` : "New role"}
      index={5}
      width={680}
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        save.mutate({ name: v.name, description: v.description, scope: v.scope, permissions: perms });
      }}
    >
      <FormGrid>
        <Field label="Role name" required>
          <Input name="name" defaultValue={role?.name} required autoFocus />
        </Field>
        <Field label="Sees records" hint="For leads, follow-ups, visits, customers and bookings">
          <Select name="scope" defaultValue={role?.scope ?? "all"}>
            <option value="all">All records in the workspace</option>
            <option value="own">Only those assigned to them</option>
          </Select>
        </Field>
      </FormGrid>
      <Field label="Description">
        <Textarea name="description" rows={2} defaultValue={role?.description} />
      </Field>
      <div className="border border-line">
        <div className="grid grid-cols-[1fr_repeat(3,72px)] border-b border-line bg-surface-2 px-3 py-2">
          <Label>Module</Label>
          {["none", "view", "manage"].map((l) => (
            <Label key={l} className="text-center">
              {l === "none" ? "No access" : LEVEL_LABEL[l]}
            </Label>
          ))}
        </div>
        {modules.map((m) => (
          <div key={m.key} className="grid grid-cols-[1fr_repeat(3,72px)] items-center border-b border-line px-3 py-2 text-sm last:border-b-0">
            <span>{m.label}</span>
            {["none", "view", "manage"].map((l) => (
              <label key={l} className="flex cursor-pointer justify-center">
                <input type="radio" name={`perm-${m.key}`} checked={perms[m.key] === l} onChange={() => setPerms((p) => ({ ...p, [m.key]: l }))} className="h-4 w-4 accent-[var(--accent)]" aria-label={`${m.label}: ${l}`} />
              </label>
            ))}
          </div>
        ))}
      </div>
    </FormModal>
  );
}

function DepartmentForm({ department, onClose }) {
  const toast = useToast();
  const editing = Boolean(department?.id);
  const save = useAction((body) => (editing ? api.patch(`/departments/${department.id}`, body) : api.post("/departments", body)), {
    invalidate: INV,
    onSuccess: () => (toast("Saved"), onClose()),
  });
  return (
    <FormModal open onClose={onClose} title={editing ? `Edit ${department.name}` : "New department"} index={5} width={480} pending={save.isPending} error={save.error} onSubmit={(e) => (e.preventDefault(), save.mutate(formValues(e.currentTarget)))}>
      <Field label="Name" required>
        <Input name="name" defaultValue={department?.name} required autoFocus />
      </Field>
      <Field label="Description">
        <Textarea name="description" rows={2} defaultValue={department?.description} />
      </Field>
    </FormModal>
  );
}

export default function DepartmentsPage() {
  const session = useSession();
  const toast = useToast();
  const [tab, setTab] = useState("roles");
  const [roleModal, setRoleModal] = useState(null);
  const [deptModal, setDeptModal] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const roles = useApi("/roles");
  const departments = useApi("/departments");
  const unlocked = session.hasFeature("customRoles");
  const canEdit = unlocked && session.can("settings", "manage");

  const del = useAction(({ kind, id }) => api.del(`/${kind}/${id}`), {
    invalidate: INV,
    onSuccess: () => (toast("Deleted"), setConfirm(null)),
    onError: (e) => (toast(e.message, "bad"), setConfirm(null)),
  });

  return (
    <>
      <PageHeader
        index={5}
        section="People"
        title="Departments & roles"
        description="Roles decide what each person can see and change. Departments group your team."
        actions={
          canEdit && (
            <Button variant="primary" icon={Plus} onClick={() => (tab === "roles" ? setRoleModal({}) : setDeptModal({}))}>
              {tab === "roles" ? "New role" : "New department"}
            </Button>
          )
        }
      />
      {!unlocked && (
        <div className="mb-5 flex items-center gap-3 border border-line bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <Lock size={14} className="shrink-0 text-ink-3" />
          Custom roles and departments are part of {planFor("customRoles").name}. You can use the standard ones below; contact Estiq to upgrade.
        </div>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "roles", label: "Roles", count: roles.data?.rows.length },
          { value: "departments", label: "Departments", count: departments.data?.length },
        ]}
      />
      <div className="mt-4">
        {tab === "roles" && (
          <>
            {roles.isLoading && <Loading />}
            {roles.error && <ErrorState error={roles.error} retry={roles.refetch} />}
            {roles.data && (
              <div className="grid gap-px border border-line bg-line lg:grid-cols-2">
                {roles.data.rows.map((r) => (
                  <div key={r.id} className="bg-surface p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          {r.isSystem && <ShieldCheck size={15} className="text-accent-ink" />}
                          <p className="font-display text-xl">{r.name}</p>
                        </div>
                        <p className="mt-1 text-sm text-ink-3">{r.description}</p>
                      </div>
                      {canEdit && !r.isSystem && (
                        <div className="flex gap-1">
                          <button onClick={() => setRoleModal(r)} className="p-1.5 text-ink-3 hover:text-ink" aria-label={`Edit ${r.name}`}>
                            <Pencil size={14} />
                          </button>
                          <button onClick={() => setConfirm({ kind: "roles", id: r.id, name: r.name })} className="p-1.5 text-ink-3 hover:text-bad" aria-label={`Delete ${r.name}`}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Badge dot={false}>{r.members} people</Badge>
                      <Badge tone={r.scope === "own" ? "warn" : "neutral"} dot={false}>
                        {r.scope === "own" ? "Own records only" : "All records"}
                      </Badge>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-x-6 border-t border-line pt-3 sm:grid-cols-2">
                      {roles.data.modules.map((m) => {
                        const lvl = r.permissions?.[m.key] ?? "none";
                        return (
                          <div key={m.key} className="flex items-center justify-between border-b border-line py-1.5 text-xs">
                            <span className="truncate text-ink-2">{m.label}</span>
                            <span className={cx("font-mono uppercase tracking-wide", lvl === "manage" ? "text-accent-ink" : lvl === "view" ? "text-ink" : "text-ink-3")}>{LEVEL_LABEL[lvl]}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {tab === "departments" && (
          <Panel flush>
            {departments.isLoading && <Loading />}
            {departments.data?.length === 0 && <Empty icon={Network} title="No departments" />}
            {departments.data?.map((d, i) => (
              <div key={d.id} className="grid grid-cols-[48px_1fr_auto] items-center gap-4 border-b border-line px-4 py-4 last:border-b-0">
                <span className="label text-accent-ink">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <p className="font-medium">{d.name}</p>
                  {d.description && <p className="text-sm text-ink-3">{d.description}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="label text-ink-3">{d.members} people</span>
                  {canEdit && (
                    <>
                      <button onClick={() => setDeptModal(d)} className="p-1.5 text-ink-3 hover:text-ink" aria-label={`Edit ${d.name}`}>
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => setConfirm({ kind: "departments", id: d.id, name: d.name })} className="p-1.5 text-ink-3 hover:text-bad" aria-label={`Delete ${d.name}`}>
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </Panel>
        )}
      </div>

      {roleModal && roles.data && <RoleForm role={roleModal.id ? roleModal : null} modules={roles.data.modules} onClose={() => setRoleModal(null)} />}
      {deptModal && <DepartmentForm department={deptModal.id ? deptModal : null} onClose={() => setDeptModal(null)} />}
      <Confirm open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={() => del.mutate(confirm)} loading={del.isPending} danger title={`Delete ${confirm?.name}?`} body={confirm?.kind === "roles" ? "Only roles nobody has can be deleted." : "People in it keep their accounts, without a department."} confirmLabel="Delete" />
    </>
  );
}
