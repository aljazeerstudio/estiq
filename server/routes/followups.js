import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { FOLLOW_UP_TYPES } from "@/lib/realestate";
import { assertOwned, f, fail, findOr404, idParam, logActivity, ownOnly, parse, perm, pick } from "@/server/http";

const { followUps, leads, customers, users } = schema;
const TYPES = FOLLOW_UP_TYPES.map((t) => t.key);

// Day boundaries in the browser's timezone, sent as ?tz=<minutes offset> (Date#getTimezoneOffset).
function dayBounds(c) {
  const tz = Number(c.req.query("tz"));
  const offset = Number.isFinite(tz) && Math.abs(tz) <= 840 ? tz : -330; // default IST
  const now = new Date();
  const local = new Date(now.getTime() - offset * 60000);
  local.setUTCHours(0, 0, 0, 0);
  const start = new Date(local.getTime() + offset * 60000);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

export const followUpRoutes = new Hono()
  .get("/", perm("followups"), async (c) => {
    const ctx = c.get("ctx");
    const bucket = c.req.query("bucket") ?? "today";
    const { start, end } = dayBounds(c);
    const mine = ownOnly(c) || c.req.query("mine") === "1" ? eq(followUps.assignedTo, ctx.user.id) : undefined;
    const pending = eq(followUps.status, "pending");
    const conds = {
      overdue: and(pending, lt(followUps.dueAt, start)),
      today: and(pending, gte(followUps.dueAt, start), lt(followUps.dueAt, end)),
      upcoming: and(pending, gte(followUps.dueAt, end)),
      done: eq(followUps.status, "done"),
    };
    if (!conds[bucket]) fail(400, "Unknown list");

    const [rows, counts] = await Promise.all([
      ctx.db
        .select({
          ...pick(followUps, ["id", "type", "dueAt", "status", "notes", "outcome", "completedAt", "leadId", "customerId", "assignedTo"]),
          leadName: leads.name,
          leadPhone: leads.phone,
          leadStatus: leads.status,
          customerName: customers.name,
          customerPhone: customers.phone,
          assignee: users.name,
        })
        .from(followUps)
        .leftJoin(leads, eq(leads.id, followUps.leadId))
        .leftJoin(customers, eq(customers.id, followUps.customerId))
        .leftJoin(users, eq(users.id, followUps.assignedTo))
        .where(and(conds[bucket], mine))
        .orderBy(bucket === "done" ? desc(followUps.completedAt) : asc(followUps.dueAt))
        .limit(200),
      Promise.all(
        ["overdue", "today", "upcoming"].map(async (b) => {
          const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(followUps).where(and(conds[b], mine));
          return [b, n];
        })
      ),
    ]);
    return c.json({ rows, counts: Object.fromEntries(counts) });
  })

  .post("/", perm("followups", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(
      c,
      z
        .object({
          leadId: f.ref(),
          customerId: f.ref(),
          type: f.oneOf(TYPES),
          dueAt: f.datetime().refine((d) => d !== null, "Pick when"),
          notes: f.text(2000),
          assignedTo: f.ref(),
        })
        .refine((x) => x.leadId || x.customerId, { message: "Pick a lead or customer" })
    );
    if (ownOnly(c) || !v.assignedTo) v.assignedTo = ctx.user.id;
    await assertOwned(ctx.db, [
      [leads, v.leadId],
      [customers, v.customerId],
      [users, v.assignedTo],
    ]);
    if (ownOnly(c) && v.leadId) {
      const [own] = await ctx.db.select({ id: leads.id }).from(leads).where(and(eq(leads.id, v.leadId), eq(leads.assignedTo, ctx.user.id)));
      if (!own) fail(403, "Your role can only work leads assigned to you.");
    }
    const [row] = await ctx.db.insert(followUps).values({ ...v, orgId: ctx.org.id }).returning();
    if (v.leadId) await logActivity(ctx.db, ctx, { leadId: v.leadId, kind: "followup", message: `Follow-up (${v.type}) scheduled` });
    return c.json(row, 201);
  })

  // Complete (with an outcome, and optionally the next follow-up), reschedule, cancel or reopen.
  .patch("/:id", perm("followups", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const fu = await findOr404(ctx.db, followUps, idParam(c), (cond) => (ownOnly(c) ? and(cond, eq(followUps.assignedTo, ctx.user.id)) : cond));
    const v = await parse(
      c,
      z.object({
        status: f.oneOf(["pending", "done", "cancelled"]).optional(),
        outcome: f.text(2000).optional(),
        dueAt: f.datetime().optional(),
        notes: f.text(2000).optional(),
        type: f.oneOf(TYPES).optional(),
        next: z.object({ type: f.oneOf(TYPES), dueAt: f.datetime().refine((d) => d !== null, "Pick when the next follow-up is") }).optional(),
      })
    );
    const { next, ...set } = v;
    if (set.status === "done") set.completedAt = new Date();
    if (set.status === "pending") set.completedAt = null;

    const row = await ctx.db.transaction(async (tx) => {
      const [updated] = await tx.update(followUps).set(set).where(eq(followUps.id, fu.id)).returning();
      if (set.status === "done" && fu.leadId) {
        await tx.update(leads).set({ lastContactedAt: new Date() }).where(eq(leads.id, fu.leadId));
        // A new lead that's been reached is now contacted.
        await tx.update(leads).set({ status: "contacted" }).where(and(eq(leads.id, fu.leadId), eq(leads.status, "new")));
        await logActivity(tx, ctx, { leadId: fu.leadId, kind: "followup", message: `Follow-up done (${fu.type})${set.outcome ? `: ${set.outcome}` : ""}` });
      }
      if (next) {
        await tx.insert(followUps).values({ orgId: ctx.org.id, leadId: fu.leadId, customerId: fu.customerId, type: next.type, dueAt: next.dueAt, assignedTo: fu.assignedTo });
      }
      return updated;
    });
    return c.json(row);
  })

  .delete("/:id", perm("followups", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const fu = await findOr404(ctx.db, followUps, idParam(c), (cond) => (ownOnly(c) ? and(cond, eq(followUps.assignedTo, ctx.user.id)) : cond));
    await ctx.db.delete(followUps).where(eq(followUps.id, fu.id));
    return c.json({ ok: true });
  });
