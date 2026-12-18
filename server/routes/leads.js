import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { alias } from "drizzle-orm/pg-core";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { LEAD_STATUSES, LEAD_SOURCES, leadStatus } from "@/lib/realestate";
import { assertOwned, f, fail, findOr404, idParam, logActivity, ownOnly, parse, perm, pick } from "@/server/http";

const { leads, projects, users, followUps, siteVisits, activities, customers, waMessages } = schema;
const STATUS_KEYS = LEAD_STATUSES.map((s) => s.key);

const leadFields = {
  name: f.required("Enter the lead's name", 120),
  phone: f.phone(),
  email: f.email(),
  source: f.text(60),
  status: f.oneOf(STATUS_KEYS).optional(),
  temperature: f.oneOf(["hot", "warm", "cold"]).optional(),
  budgetMin: f.money(),
  budgetMax: f.money(),
  configuration: f.text(40),
  preferredLocation: f.text(120),
  projectId: f.ref(),
  assignedTo: f.ref(),
  notes: f.text(4000),
  lostReason: f.text(200),
};

const createSchema = z
  .object({ ...leadFields, followUpAt: f.datetime().optional() })
  .refine((v) => v.phone || v.email, { message: "Add a phone number or an email" })
  .refine((v) => !v.budgetMin || !v.budgetMax || v.budgetMin <= v.budgetMax, { message: "Budget: minimum is above maximum" });

const updateSchema = z.object(Object.fromEntries(Object.entries(leadFields).map(([k, v]) => [k, v.optional()])));

// The lead, if this user may see it (own-scope roles only see leads assigned to them).
async function loadLead(c, id) {
  const ctx = c.get("ctx");
  return findOr404(ctx.db, leads, id, (cond) => (ownOnly(c) ? and(cond, eq(leads.assignedTo, ctx.user.id)) : cond));
}

export const leadRoutes = new Hono()
  .get("/", perm("leads"), async (c) => {
    const ctx = c.get("ctx");
    const q = c.req.query("q")?.trim();
    const status = c.req.query("status");
    const source = c.req.query("source");
    const temperature = c.req.query("temperature");
    const assignee = c.req.query("assignee");
    const project = c.req.query("project");
    const page = Math.max(1, Number(c.req.query("page")) || 1);
    const size = 50;

    const base = [
      ownOnly(c) ? eq(leads.assignedTo, ctx.user.id) : undefined,
      q ? or(ilike(leads.name, `%${q}%`), ilike(leads.phone, `%${q}%`), ilike(leads.email, `%${q}%`)) : undefined,
      source ? eq(leads.source, source) : undefined,
      temperature ? eq(leads.temperature, temperature) : undefined,
      assignee === "me" ? eq(leads.assignedTo, ctx.user.id) : assignee === "none" ? sql`${leads.assignedTo} is null` : assignee ? eq(leads.assignedTo, assignee) : undefined,
      project ? eq(leads.projectId, project) : undefined,
    ];
    const where = and(...base, status === "open" ? inArray(leads.status, STATUS_KEYS.filter((s) => s !== "won" && s !== "lost")) : status ? eq(leads.status, status) : undefined);

    const nextFollowUp = ctx.db
      .select({ leadId: followUps.leadId, dueAt: sql`min(${followUps.dueAt})`.as("next_due") })
      .from(followUps)
      .where(eq(followUps.status, "pending"))
      .groupBy(followUps.leadId)
      .as("nf");

    const [rows, [{ total }], counts] = await Promise.all([
      ctx.db
        .select({
          id: leads.id,
          name: leads.name,
          phone: leads.phone,
          email: leads.email,
          source: leads.source,
          status: leads.status,
          temperature: leads.temperature,
          budgetMin: leads.budgetMin,
          budgetMax: leads.budgetMax,
          configuration: leads.configuration,
          createdAt: leads.createdAt,
          lastContactedAt: leads.lastContactedAt,
          project: projects.name,
          assignee: users.name,
          assignedTo: leads.assignedTo,
          nextFollowUp: nextFollowUp.dueAt,
        })
        .from(leads)
        .leftJoin(projects, eq(projects.id, leads.projectId))
        .leftJoin(users, eq(users.id, leads.assignedTo))
        .leftJoin(nextFollowUp, eq(nextFollowUp.leadId, leads.id))
        .where(where)
        .orderBy(desc(leads.createdAt))
        .limit(size)
        .offset((page - 1) * size),
      ctx.db.select({ total: sql`count(*)`.mapWith(Number) }).from(leads).where(where),
      ctx.db
        .select({ status: leads.status, n: sql`count(*)`.mapWith(Number) })
        .from(leads)
        .where(and(...base))
        .groupBy(leads.status),
    ]);
    return c.json({ rows, total, page, pages: Math.max(1, Math.ceil(total / size)), counts: Object.fromEntries(counts.map((r) => [r.status, r.n])) });
  })

  .post("/", perm("leads", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(c, createSchema);
    const { followUpAt, ...values } = v;
    if (ownOnly(c) || !values.assignedTo) values.assignedTo = ctx.user.id;
    await assertOwned(ctx.db, [
      [projects, values.projectId],
      [users, values.assignedTo],
    ]);
    const lead = await ctx.db.transaction(async (tx) => {
      const [row] = await tx.insert(leads).values({ ...values, orgId: ctx.org.id }).returning();
      await logActivity(tx, ctx, { leadId: row.id, kind: "created", message: `Lead added${row.source ? ` from ${row.source}` : ""}` });
      if (followUpAt) {
        await tx.insert(followUps).values({ orgId: ctx.org.id, leadId: row.id, type: "call", dueAt: followUpAt, assignedTo: row.assignedTo, notes: "First call" });
      }
      return row;
    });
    return c.json(lead, 201);
  })

  .get("/sources", perm("leads"), (c) => c.json(LEAD_SOURCES))

  .get("/:id", perm("leads"), async (c) => {
    const ctx = c.get("ctx");
    const lead = await loadLead(c, idParam(c));
    const assignee = alias(users, "assignee");
    const [[meta], fus, visits, acts, [wa]] = await Promise.all([
      ctx.db
        .select({ project: projects.name, assignee: assignee.name, customer: customers.name })
        .from(leads)
        .leftJoin(projects, eq(projects.id, leads.projectId))
        .leftJoin(assignee, eq(assignee.id, leads.assignedTo))
        .leftJoin(customers, eq(customers.id, leads.customerId))
        .where(eq(leads.id, lead.id)),
      ctx.db
        .select({ ...pick(followUps, ["id", "type", "dueAt", "status", "notes", "outcome", "completedAt"]), assignee: users.name })
        .from(followUps)
        .leftJoin(users, eq(users.id, followUps.assignedTo))
        .where(eq(followUps.leadId, lead.id))
        .orderBy(desc(followUps.dueAt)),
      ctx.db
        .select({ ...pick(siteVisits, ["id", "scheduledAt", "status", "interest", "feedback", "pickup"]), project: projects.name, assignee: users.name })
        .from(siteVisits)
        .leftJoin(projects, eq(projects.id, siteVisits.projectId))
        .leftJoin(users, eq(users.id, siteVisits.assignedTo))
        .where(eq(siteVisits.leadId, lead.id))
        .orderBy(desc(siteVisits.scheduledAt)),
      ctx.db
        .select({ id: activities.id, kind: activities.kind, message: activities.message, createdAt: activities.createdAt, user: users.name })
        .from(activities)
        .leftJoin(users, eq(users.id, activities.userId))
        .where(eq(activities.leadId, lead.id))
        .orderBy(desc(activities.createdAt))
        .limit(100),
      ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(waMessages).where(eq(waMessages.leadId, lead.id)),
    ]);
    return c.json({ ...lead, ...meta, followUps: fus, visits, activities: acts, whatsappMessages: wa.n });
  })

  .patch("/:id", perm("leads", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const lead = await loadLead(c, idParam(c));
    const v = await parse(c, updateSchema);
    if (ownOnly(c) && v.assignedTo && v.assignedTo !== ctx.user.id) fail(403, "Your role can only work leads assigned to you.");
    if (v.status === "lost" && !(v.lostReason ?? lead.lostReason)) fail(400, "Add a reason the lead was lost");
    await assertOwned(ctx.db, [
      [projects, v.projectId],
      [users, v.assignedTo],
    ]);
    const [row] = await ctx.db.transaction(async (tx) => {
      const updated = await tx.update(leads).set(v).where(eq(leads.id, lead.id)).returning();
      if (v.status && v.status !== lead.status) {
        await logActivity(tx, ctx, { leadId: lead.id, kind: "status", message: `Status: ${leadStatus(lead.status).label} → ${leadStatus(v.status).label}${v.status === "lost" && v.lostReason ? ` (${v.lostReason})` : ""}` });
      }
      if (v.assignedTo && v.assignedTo !== lead.assignedTo) {
        const [u] = await tx.select({ name: users.name }).from(users).where(eq(users.id, v.assignedTo));
        await logActivity(tx, ctx, { leadId: lead.id, kind: "assigned", message: `Assigned to ${u?.name ?? "someone"}` });
      }
      return updated;
    });
    return c.json(row);
  })

  .delete("/:id", perm("leads", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const lead = await loadLead(c, idParam(c));
    await ctx.db.delete(leads).where(eq(leads.id, lead.id));
    return c.json({ ok: true });
  })

  .post("/:id/notes", perm("leads", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const lead = await loadLead(c, idParam(c));
    const { note } = await parse(c, z.object({ note: f.required("Write a note", 2000) }));
    await logActivity(ctx.db, ctx, { leadId: lead.id, kind: "note", message: note });
    return c.json({ ok: true }, 201);
  })

  // Makes the lead a customer (or returns the one already made), ready for a booking.
  .post("/:id/convert", perm("customers", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const lead = await loadLead(c, idParam(c));
    if (lead.customerId) return c.json({ customerId: lead.customerId });
    const customer = await ctx.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(customers)
        .values({ orgId: ctx.org.id, name: lead.name, phone: lead.phone, email: lead.email, ownerId: lead.assignedTo ?? ctx.user.id })
        .returning();
      await tx.update(leads).set({ customerId: row.id, status: lead.status === "won" ? "won" : "negotiation" }).where(eq(leads.id, lead.id));
      await logActivity(tx, ctx, { leadId: lead.id, customerId: row.id, kind: "converted", message: "Converted to a customer" });
      return row;
    });
    return c.json({ customerId: customer.id }, 201);
  });
