"use client";

import { useState } from "react";
import { KeyRound, Plus, UserRound } from "lucide-react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { relative } from "@/lib/format";
import { Avatar, Badge, Button, Confirm, Credentials, Empty, ErrorState, Field, FormGrid, Input, Label, Loading, Modal, PageHeader, Select, Table, Td, Th, Tr, cx } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { useOptions } from "@/components/pickers";
import { useSession } from "@/components/session";
import { useToast } from "@/components/toast";

const INV = ["/employees", "/options", "/roles", "/departments"];

function EmployeeForm({ employee, onClose, onCreated }) {
  const toast = useToast();
  const { roles, departments } = useOptions();
  const editing = Boolean(employee?.id);
  const save = useAction((body) => (editing ? api.patch(`/employees/${employee.id}`, body) : api.post("/employees", body)), {
    invalidate: INV,
    onSuccess: (res) => {
      if (editing) {
        toast("Saved");
        onClose();
      } else onCreated(res.credentials);
    },
  });
  return (
    <FormModal
      open
      onClose={onClose}
      title={editing ? `Edit ${employee.name}` : "Add an employee"}
      index={5}
      width={620}
      submitLabel={editing ? "Save" : "Add and create login"}
      pending={save.isPending}
      error={save.error}
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        if (editing) delete v.email;
        save.mutate(v);
      }}
    >
      <FormGrid>
        <Field label="Name" required>
          <Input name="name" defaultValue={employee?.name} required autoFocus />
        </Field>
        <Field label="Work email" required hint={editing ? "Email can't be changed" : "They'll sign in with this"}>
          <Input name="email" type="email" defaultValue={employee?.email} required disabled={editing} />
        </Field>
        <Field label="Phone">
          <Input name="phone" type="tel" defaultValue={employee?.phone} />
        </Field>
        <Field label="Designation">
          <Input name="designation" defaultValue={employee?.designation} placeholder="Sales Executive" />
        </Field>
        {!employee?.isOwner && (
          <Field label="Role" required hint="Decides what they can see and do">
            <Select name="roleId" defaultValue={employee?.roleId ?? roles.find((r) => r.name === "Sales executive")?.id ?? ""} required>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Department">
          <Select name="departmentId" defaultValue={employee?.departmentId ?? ""} placeholder="None">
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>
    </FormModal>
  );
}

export default function EmployeesPage() {
  const session = useSession();
  const toast = useToast();
  const { data, error, refetch, isLoading } = useApi("/employees");
  const [editing, setEditing] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const canEdit = session.can("employees", "manage");

  const setActive = useAction(({ id, isActive }) => api.patch(`/employees/${id}`, { isActive }), {
    invalidate: INV,
    onSuccess: () => (toast("Updated"), setConfirm(null)),
    onError: (e) => (toast(e.message, "bad"), setConfirm(null)),
  });
  const reset = useAction((id) => api.post(`/employees/${id}/reset-password`), {
    invalidate: INV,
    onSuccess: (r) => (setConfirm(null), setCredentials(r.credentials)),
    onError: (e) => (toast(e.message, "bad"), setConfirm(null)),
  });

  const seats = data?.seats;
  const full = seats?.limit !== null && seats?.limit !== undefined && seats.used >= seats.limit;

  return (
    <>
      <PageHeader
        index={5}
        section="People"
        title="Employees"
        description="Everyone who signs in to your workspace, their role and department."
        meta={seats && <Label>{seats.limit ? `${seats.used} of ${seats.limit} seats on ${seats.plan}` : `${seats.used} active · unlimited seats on ${seats.plan}`}</Label>}
        actions={
          canEdit && (
            <Button variant="primary" icon={Plus} onClick={() => setEditing({})} disabled={full} title={full ? "Seat limit reached for your plan" : undefined}>
              Add employee
            </Button>
          )
        }
      />
      {seats?.limit && (
        <div className="mb-6 h-1 w-full bg-surface-2">
          <div className={cx("h-full", full ? "bg-bad" : "bg-accent")} style={{ width: `${Math.min(100, (seats.used / seats.limit) * 100)}%` }} />
        </div>
      )}
      <div className="border border-line bg-surface">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data?.rows.length === 0 && <Empty icon={UserRound} title="No one here yet" />}
        {data?.rows.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Person</Th>
                <Th>Role</Th>
                <Th>Department</Th>
                <Th>Last sign-in</Th>
                <Th>Status</Th>
                {canEdit && <Th />}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((u) => (
                <Tr key={u.id} className={cx(!u.isActive && "opacity-60")}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} size={32} />
                      <div>
                        <div className="font-medium">
                          {u.name}
                          {u.id === session.user.id && <span className="ml-2 text-xs text-ink-3">(you)</span>}
                        </div>
                        <div className="text-xs text-ink-3">
                          {u.designation ? `${u.designation} · ` : ""}
                          {u.email}
                        </div>
                      </div>
                    </div>
                  </Td>
                  <Td>{u.isOwner ? <Badge tone="accent">Owner</Badge> : u.role ?? <span className="text-ink-3">No role</span>}</Td>
                  <Td className="text-ink-2">{u.department ?? "—"}</Td>
                  <Td className="text-xs text-ink-3">{u.lastLoginAt ? relative(u.lastLoginAt) : u.mustChangePassword ? "Not yet signed in" : "—"}</Td>
                  <Td>{u.isActive ? <Badge tone="good">Active</Badge> : <Badge>Deactivated</Badge>}</Td>
                  {canEdit && (
                    <Td align="right" className="whitespace-nowrap">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>
                          Edit
                        </Button>
                        {u.id !== session.user.id && (!u.isOwner || session.user.isOwner) && (
                          <Button size="sm" variant="ghost" icon={KeyRound} onClick={() => setConfirm({ kind: "reset", u })}>
                            Reset
                          </Button>
                        )}
                        {!u.isOwner && u.id !== session.user.id && (
                          <Button size="sm" variant={u.isActive ? "danger" : "secondary"} onClick={() => (u.isActive ? setConfirm({ kind: "deactivate", u }) : setActive.mutate({ id: u.id, isActive: true }))}>
                            {u.isActive ? "Deactivate" : "Reactivate"}
                          </Button>
                        )}
                      </div>
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>

      {editing && <EmployeeForm employee={editing.id ? editing : null} onClose={() => setEditing(null)} onCreated={(c) => (setEditing(null), setCredentials(c))} />}
      <Modal open={Boolean(credentials)} onClose={() => setCredentials(null)} title="Sign-in details" width={520} footer={<Button variant="primary" onClick={() => setCredentials(null)}>Done</Button>}>
        {credentials && <Credentials credentials={credentials} />}
      </Modal>
      <Confirm
        open={confirm?.kind === "deactivate"}
        onClose={() => setConfirm(null)}
        onConfirm={() => setActive.mutate({ id: confirm.u.id, isActive: false })}
        loading={setActive.isPending}
        danger
        title={`Deactivate ${confirm?.u.name}?`}
        body="They're signed out at once and can't sign in again. Their leads and history stay. You can reactivate them later."
        confirmLabel="Deactivate"
      />
      <Confirm
        open={confirm?.kind === "reset"}
        onClose={() => setConfirm(null)}
        onConfirm={() => reset.mutate(confirm.u.id)}
        loading={reset.isPending}
        title={`Reset ${confirm?.u.name}'s password?`}
        body="They get a new temporary password (shown once) and are signed out everywhere."
        confirmLabel="Reset password"
      />
    </>
  );
}
