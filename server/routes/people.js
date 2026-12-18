import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { LEVELS, MODULES } from "@/lib/permissions";
import { planOf } from "@/lib/plans";
import { hashPassword, temporaryPassword } from "@/lib/passwords";
import { assertOwned, f, fail, feature, findOr404, idParam, parse, perm, pick } from "@/server/http";

const { users, roles, departments } = schema;

function signInUrl(c) {
  if (process.env.APP_HOST) return `https://${process.env.APP_HOST}/login`;
  const url = new URL(c.req.url);
  return `${c.req.header("x-forwarded-proto") ?? url.protocol.replace(":", "")}://${c.req.header("x-forwarded-host") ?? url.host}/login`;
}

const employeeSchema = z.object({
  name: f.required("Enter their name", 120),
  email: z.email("Enter a valid email").transform((e) => e.trim().toLowerCase()),
  phone: f.phone(),
  designation: f.text(120),
  roleId: f.ref().refine((x) => x !== null, "Pick a role"),
  departmentId: f.ref(),
});

const roleSchema = z.object({
  name: f.required("Name the role", 60),
  description: f.text(240),
  scope: f.oneOf(["all", "own"]),
  permissions: z.object(Object.fromEntries(MODULES.map((m) => [m.key, z.enum(LEVELS)]))),
});

export const peopleRoutes = new Hono()
  // ---------- Employees ----------
  .get("/employees", perm("employees"), async (c) => {
    const ctx = c.get("ctx");
    const rows = await ctx.db
      .select({
        ...pick(users, ["id", "name", "email", "phone", "designation", "isOwner", "isActive", "lastLoginAt", "createdAt", "roleId", "departmentId", "mustChangePassword"]),
        role: roles.name,
        department: departments.name,
      })
      .from(users)
      .leftJoin(roles, eq(roles.id, users.roleId))
      .leftJoin(departments, eq(departments.id, users.departmentId))
      .orderBy(sql`${users.isOwner} desc`, asc(users.name));
    const plan = planOf(ctx.org.plan);
    return c.json({ rows, seats: { used: rows.filter((r) => r.isActive).length, limit: plan.users, plan: plan.name } });
  })

  .post("/employees", perm("employees", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(c, employeeSchema);
    await assertOwned(ctx.db, [
      [roles, v.roleId],
      [departments, v.departmentId],
    ]);
    const plan = planOf(ctx.org.plan);
    if (plan.users !== null) {
      const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(users).where(eq(users.isActive, true));
      if (n >= plan.users) fail(402, `The ${plan.name} plan includes ${plan.users} users. Contact Estiq to upgrade.`, "upgrade");
    }
    const password = temporaryPassword();
    try {
      await ctx.db.insert(users).values({ ...v, orgId: ctx.org.id, passwordHash: await hashPassword(password), mustChangePassword: true });
    } catch (e) {
      if (String(e?.cause?.message ?? e?.message).includes("users_email_idx")) fail(409, "That email already has an Estiq account");
      throw e;
    }
    return c.json({ ok: true, credentials: { name: v.name, email: v.email, password, signInUrl: signInUrl(c) } }, 201);
  })

  .patch("/employees/:id", perm("employees", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const target = await findOr404(ctx.db, users, idParam(c));
    const v = await parse(
      c,
      z.object({
        name: f.required("Enter their name", 120).optional(),
        phone: f.phone().optional(),
        designation: f.text(120).optional(),
        roleId: f.ref().optional(),
        departmentId: f.ref().optional(),
        isActive: z.boolean().optional(),
      })
    );
    if (target.isOwner && (v.isActive === false || v.roleId !== undefined)) fail(400, "The workspace owner always keeps full access.");
    if (target.id === ctx.user.id && v.isActive === false) fail(400, "You can't deactivate yourself.");
    await assertOwned(ctx.db, [
      [roles, v.roleId],
      [departments, v.departmentId],
    ]);
    if (v.isActive === true && !target.isActive) {
      const plan = planOf(ctx.org.plan);
      if (plan.users !== null) {
        const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(users).where(eq(users.isActive, true));
        if (n >= plan.users) fail(402, `The ${plan.name} plan includes ${plan.users} users. Contact Estiq to upgrade.`, "upgrade");
      }
    }
    // Losing access or changing role signs them out everywhere.
    const resign = v.isActive === false || (v.roleId !== undefined && v.roleId !== target.roleId);
    await ctx.db
      .update(users)
      .set({ ...v, ...(resign ? { tokenVersion: sql`${users.tokenVersion} + 1` } : {}) })
      .where(eq(users.id, target.id));
    return c.json({ ok: true });
  })

  .post("/employees/:id/reset-password", perm("employees", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const target = await findOr404(ctx.db, users, idParam(c));
    if (target.isOwner && !ctx.user.isOwner) fail(403, "Only the owner can reset the owner's password.");
    if (target.id === ctx.user.id) fail(400, "Change your own password from Settings.");
    const password = temporaryPassword();
    await ctx.db
      .update(users)
      .set({ passwordHash: await hashPassword(password), mustChangePassword: true, tokenVersion: sql`${users.tokenVersion} + 1`, failedLogins: 0, lockedUntil: null })
      .where(eq(users.id, target.id));
    return c.json({ ok: true, credentials: { name: target.name, email: target.email, password, signInUrl: signInUrl(c) } });
  })

  // ---------- Departments ----------
  .get("/departments", perm("employees"), async (c) => {
    const ctx = c.get("ctx");
    const counts = ctx.db
      .select({ departmentId: users.departmentId, n: sql`count(*)`.mapWith(Number).as("members") })
      .from(users)
      .where(eq(users.isActive, true))
      .groupBy(users.departmentId)
      .as("dc");
    const rows = await ctx.db
      .select({ ...pick(departments, ["id", "name", "description", "createdAt"]), members: counts.n })
      .from(departments)
      .leftJoin(counts, eq(counts.departmentId, departments.id))
      .orderBy(asc(departments.name));
    return c.json(rows.map((r) => ({ ...r, members: r.members ?? 0 })));
  })

  .post("/departments", perm("settings", "manage"), feature("customRoles"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(c, z.object({ name: f.required("Name the department", 80), description: f.text(240) }));
    const [row] = await ctx.db.insert(departments).values({ ...v, orgId: ctx.org.id }).returning();
    return c.json(row, 201);
  })

  .patch("/departments/:id", perm("settings", "manage"), feature("customRoles"), async (c) => {
    const ctx = c.get("ctx");
    const d = await findOr404(ctx.db, departments, idParam(c));
    const v = await parse(c, z.object({ name: f.required("Name the department", 80).optional(), description: f.text(240).optional() }));
    const [row] = await ctx.db.update(departments).set(v).where(eq(departments.id, d.id)).returning();
    return c.json(row);
  })

  .delete("/departments/:id", perm("settings", "manage"), feature("customRoles"), async (c) => {
    const ctx = c.get("ctx");
    const d = await findOr404(ctx.db, departments, idParam(c));
    await ctx.db.delete(departments).where(eq(departments.id, d.id));
    return c.json({ ok: true });
  })

  // ---------- Roles ----------
  .get("/roles", perm("employees"), async (c) => {
    const ctx = c.get("ctx");
    const counts = ctx.db
      .select({ roleId: users.roleId, n: sql`count(*)`.mapWith(Number).as("members") })
      .from(users)
      .where(and(eq(users.isActive, true), eq(users.isOwner, false)))
      .groupBy(users.roleId)
      .as("rc");
    const rows = await ctx.db
      .select({ role: roles, members: counts.n })
      .from(roles)
      .leftJoin(counts, eq(counts.roleId, roles.id))
      .orderBy(sql`${roles.isSystem} desc`, asc(roles.name));
    return c.json({ rows: rows.map((r) => ({ ...r.role, members: r.members ?? 0 })), modules: MODULES });
  })

  .post("/roles", perm("settings", "manage"), feature("customRoles"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(c, roleSchema);
    const [row] = await ctx.db.insert(roles).values({ ...v, orgId: ctx.org.id }).returning();
    return c.json(row, 201);
  })

  .patch("/roles/:id", perm("settings", "manage"), feature("customRoles"), async (c) => {
    const ctx = c.get("ctx");
    const role = await findOr404(ctx.db, roles, idParam(c));
    if (role.isSystem) fail(400, "The Administrator role always has full access.");
    const v = await parse(c, roleSchema.partial());
    const [row] = await ctx.db.update(roles).set(v).where(eq(roles.id, role.id)).returning();
    // Permissions are read on every request, so changes apply at once without signing anyone out.
    return c.json(row);
  })

  .delete("/roles/:id", perm("settings", "manage"), feature("customRoles"), async (c) => {
    const ctx = c.get("ctx");
    const role = await findOr404(ctx.db, roles, idParam(c));
    if (role.isSystem) fail(400, "The Administrator role can't be deleted.");
    const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(users).where(and(eq(users.roleId, role.id), ne(users.isOwner, true)));
    if (n) fail(409, `${n} ${n === 1 ? "person has" : "people have"} this role. Move them to another role first.`);
    await ctx.db.delete(roles).where(eq(roles.id, role.id));
    return c.json({ ok: true });
  });
