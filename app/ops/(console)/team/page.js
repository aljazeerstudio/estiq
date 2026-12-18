"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { api, formValues, useAction, useApi } from "@/lib/api";
import { relative } from "@/lib/format";
import { Avatar, Badge, Button, Credentials, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, Table, Td, Th, Tr, cx } from "@/components/ui";
import { FormModal } from "@/components/forms";
import { useToast } from "@/components/toast";
import { useOps } from "../shell";

export default function OpsTeam() {
  const me = useOps();
  const toast = useToast();
  const { data, error, refetch, isLoading } = useApi("/ops/team");
  const [adding, setAdding] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const isAdmin = me.role === "admin";
  const add = useAction((body) => api.post("/ops/team", body), { invalidate: ["/ops/team"], onSuccess: (r) => (setAdding(false), setCredentials(r.credentials)) });
  const patch = useAction(({ id, ...body }) => api.patch(`/ops/team/${id}`, body), { invalidate: ["/ops/team"], onSuccess: () => toast("Updated"), onError: (e) => toast(e.message, "bad") });
  const reset = useAction((id) => api.post(`/ops/team/${id}/reset`), { onSuccess: (r) => setCredentials(r.credentials), onError: (e) => toast(e.message, "bad") });

  return (
    <>
      <PageHeader
        index={4}
        section="Estiq"
        title="Ops team"
        description="Admins manage everything, including suspensions and this team. Staff create and look after workspaces."
        actions={
          isAdmin && (
            <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
              Add teammate
            </Button>
          )
        }
      />
      <div className="border border-line bg-surface">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data && (
          <Table>
            <thead>
              <tr>
                <Th>Person</Th>
                <Th>Role</Th>
                <Th>Last sign-in</Th>
                <Th>Status</Th>
                {isAdmin && <Th />}
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <Tr key={a.id} className={cx(!a.isActive && "opacity-60")}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={a.name} size={30} />
                      <div>
                        <div>
                          {a.name}
                          {a.id === me.id && <span className="ml-2 text-xs text-ink-3">(you)</span>}
                        </div>
                        <div className="text-xs text-ink-3">{a.email}</div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    {isAdmin && a.id !== me.id ? (
                      <Select value={a.role} onChange={(e) => patch.mutate({ id: a.id, role: e.target.value })} className="h-8 w-28 text-xs">
                        <option value="admin">Admin</option>
                        <option value="staff">Staff</option>
                      </Select>
                    ) : (
                      <Badge dot={false}>{a.role}</Badge>
                    )}
                  </Td>
                  <Td className="text-xs text-ink-3">{a.lastLoginAt ? relative(a.lastLoginAt) : "Never"}</Td>
                  <Td>{a.isActive ? <Badge tone="good">Active</Badge> : <Badge>Disabled</Badge>}</Td>
                  {isAdmin && (
                    <Td align="right">
                      {a.id !== me.id && (
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="ghost" onClick={() => reset.mutate(a.id)}>
                            Reset password
                          </Button>
                          <Button size="sm" variant={a.isActive ? "danger" : "secondary"} onClick={() => patch.mutate({ id: a.id, isActive: !a.isActive })}>
                            {a.isActive ? "Disable" : "Enable"}
                          </Button>
                        </div>
                      )}
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      <FormModal open={adding} onClose={() => setAdding(false)} title="Add teammate" width={480} pending={add.isPending} error={add.error} submitLabel="Add" onSubmit={(e) => (e.preventDefault(), add.mutate(formValues(e.currentTarget)))}>
        <Field label="Name" required>
          <Input name="name" required autoFocus />
        </Field>
        <Field label="Email" required>
          <Input name="email" type="email" required />
        </Field>
        <Field label="Role">
          <Select name="role" defaultValue="staff">
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </Select>
        </Field>
      </FormModal>
      <Modal open={Boolean(credentials)} onClose={() => setCredentials(null)} title="Sign-in details" width={500} footer={<Button variant="primary" onClick={() => setCredentials(null)}>Done</Button>}>
        {credentials && <Credentials credentials={{ ...credentials, signInUrl: typeof window !== "undefined" ? `${location.origin}/ops/login` : undefined }} />}
      </Modal>
    </>
  );
}
