import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { assertOwned, f, fail, findOr404, idParam, logActivity, ownOnly, parse, perm, pick } from "@/server/http";

const { siteVisits, leads, projects, users } = schema;
const EARLY = ["new", "contacted", "qualified"];

export const visitRoutes = new Hono()
  .get("/", perm("visits"), async (c) => {
    const ctx = c.get("ctx");
    const view = c.req.query("view") ?? "upcoming";
    const project = c.req.query("project");
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const scope = ownOnly(c) ? eq(siteVisits.assignedTo, ctx.user.id) : undefined;
    const viewCond = {
      upcoming: and(eq(siteVisits.status, "scheduled"), gte(siteVisits.scheduledAt, startOfToday)),
      past: lt(siteVisits.scheduledAt, startOfToday),
      completed: eq(siteVisits.status, "completed"),
      all: undefined,
    }[view];

    const [rows, stats] = await Promise.all([
      ctx.db
        .select({
          ...pick(siteVisits, ["id", "scheduledAt", "status", "interest", "feedback", "pickup", "leadId", "projectId", "assignedTo"]),
          leadName: leads.name,
          leadPhone: leads.phone,
          leadStatus: leads.status,
          project: projects.name,
          locality: projects.locality,
          assignee: users.name,
        })
        .from(siteVisits)
        .innerJoin(leads, eq(leads.id, siteVisits.leadId))
        .leftJoin(projects, eq(projects.id, siteVisits.projectId))
        .leftJoin(users, eq(users.id, siteVisits.assignedTo))
        .where(and(scope, viewCond, project ? eq(siteVisits.projectId, project) : undefined))
        .orderBy(view === "upcoming" ? asc(siteVisits.scheduledAt) : desc(siteVisits.scheduledAt))
        .limit(300),
      ctx.db
        .select({ status: siteVisits.status, n: sql`count(*)`.mapWith(Number) })
        .from(siteVisits)
        .where(and(scope, gte(siteVisits.scheduledAt, new Date(now.getTime() - 30 * 86_400_000))))
        .groupBy(siteVisits.status),
    ]);
    return c.json({ rows, last30: Object.fromEntries(stats.map((s) => [s.status, s.n])) });
  })

  .post("/", perm("visits", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(
      c,
      z.object({
        leadId: f.ref().refine((x) => x !== null, "Pick a lead"),
        projectId: f.ref(),
        scheduledAt: f.datetime().refine((d) => d !== null, "Pick a date and time"),
        assignedTo: f.ref(),
        pickup: f.bool().default(false),
      })
    );
    if (ownOnly(c) || !v.assignedTo) v.assignedTo = ctx.user.id;
    await assertOwned(ctx.db, [
      [leads, v.leadId],
      [projects, v.projectId],
      [users, v.assignedTo],
    ]);
    const [lead] = await ctx.db.select().from(leads).where(eq(leads.id, v.leadId));
    if (ownOnly(c) && lead.assignedTo !== ctx.user.id) fail(403, "Your role can only work leads assigned to you.");

    const row = await ctx.db.transaction(async (tx) => {
      const [visit] = await tx.insert(siteVisits).values({ ...v, projectId: v.projectId ?? lead.projectId, orgId: ctx.org.id }).returning();
      if (EARLY.includes(lead.status)) await tx.update(leads).set({ status: "visit_scheduled" }).where(eq(leads.id, lead.id));
      const when = v.scheduledAt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
      await logActivity(tx, ctx, { leadId: lead.id, kind: "visit", message: `Site visit scheduled for ${when}` });
      return visit;
    });
    return c.json(row, 201);
  })

  .patch("/:id", perm("visits", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const visit = await findOr404(ctx.db, siteVisits, idParam(c), (cond) => (ownOnly(c) ? and(cond, eq(siteVisits.assignedTo, ctx.user.id)) : cond));
    const v = await parse(
      c,
      z.object({
        status: f.oneOf(["scheduled", "completed", "cancelled", "no_show"]).optional(),
        interest: f.oneOf(["high", "medium", "low"]).nullable().optional(),
        feedback: f.text(2000).optional(),
        scheduledAt: f.datetime().optional(),
        projectId: f.ref().optional(),
        assignedTo: f.ref().optional(),
        pickup: f.bool().optional(),
      })
    );
    if (ownOnly(c) && v.assignedTo && v.assignedTo !== ctx.user.id) fail(403, "Your role can only work its own visits.");
    await assertOwned(ctx.db, [
      [projects, v.projectId],
      [users, v.assignedTo],
    ]);
    const row = await ctx.db.transaction(async (tx) => {
      const [updated] = await tx.update(siteVisits).set(v).where(eq(siteVisits.id, visit.id)).returning();
      if (v.status && v.status !== visit.status) {
        if (v.status === "completed") {
          await tx.update(leads).set({ status: "visited", lastContactedAt: new Date() }).where(and(eq(leads.id, visit.leadId), inArray(leads.status, [...EARLY, "visit_scheduled"])));
        }
        const label = { completed: "completed", cancelled: "cancelled", no_show: "marked as no-show", scheduled: "rescheduled" }[v.status];
        await logActivity(tx, ctx, { leadId: visit.leadId, kind: "visit", message: `Site visit ${label}${v.feedback ? `: ${v.feedback}` : ""}` });
      }
      return updated;
    });
    return c.json(row);
  })

  .delete("/:id", perm("visits", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const visit = await findOr404(ctx.db, siteVisits, idParam(c), (cond) => (ownOnly(c) ? and(cond, eq(siteVisits.assignedTo, ctx.user.id)) : cond));
    await ctx.db.delete(siteVisits).where(eq(siteVisits.id, visit.id));
    return c.json({ ok: true });
  });
