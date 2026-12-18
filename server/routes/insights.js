import "server-only";
import { Hono } from "hono";
import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { LEAD_STATUSES } from "@/lib/realestate";
import { feature, ownOnly, perm } from "@/server/http";

const { leads, siteVisits, bookings, payments, followUps, units, projects, users, customers } = schema;

const count = () => sql`count(*)`.mapWith(Number);
const total = (col) => sql`coalesce(sum(${col}), 0)`.mapWith(Number);
const monthOf = (col) => sql`to_char(date_trunc('month', ${col}), 'YYYY-MM')`;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function monthStart(offset = 0) {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  d.setMonth(d.getMonth() + offset);
  return d;
}

// The last n months as YYYY-MM keys, oldest first.
function monthKeys(n) {
  return Array.from({ length: n }, (_, i) => {
    const d = monthStart(i - n + 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: d.toLocaleDateString("en-IN", { month: "short" }) };
  });
}

function scopes(c) {
  const ctx = c.get("ctx");
  const me = ctx.user.id;
  const own = ownOnly(c);
  return {
    lead: own ? eq(leads.assignedTo, me) : undefined,
    visit: own ? eq(siteVisits.assignedTo, me) : undefined,
    booking: own ? eq(bookings.salespersonId, me) : undefined,
    followUp: own ? eq(followUps.assignedTo, me) : undefined,
  };
}

const live = sql`${bookings.status} <> 'cancelled'`;

export const insightRoutes = new Hono()
  .get("/dashboard", async (c) => {
    const ctx = c.get("ctx");
    const db = ctx.db;
    const s = scopes(c);
    const p = ctx.permissions;
    const now = new Date();
    const thisMonth = monthStart(0);
    const lastMonth = monthStart(-1);
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekEnd = new Date(weekStart.getTime() + 7 * 86_400_000);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);
    const months = monthKeys(6);
    const sixMonthsAgo = monthStart(-5);
    const out = { months: months.map((m) => m.label) };
    const jobs = [];

    if (can(p, "leads")) {
      jobs.push(
        (async () => {
          const [[cur], [prev], funnel, sources, trend] = await Promise.all([
            db.select({ n: count() }).from(leads).where(and(s.lead, gte(leads.createdAt, thisMonth))),
            db.select({ n: count() }).from(leads).where(and(s.lead, gte(leads.createdAt, lastMonth), lt(leads.createdAt, thisMonth))),
            db.select({ status: leads.status, n: count() }).from(leads).where(s.lead).groupBy(leads.status),
            db
              .select({ source: leads.source, n: count(), won: sql`count(*) filter (where ${leads.status} = 'won')`.mapWith(Number) })
              .from(leads)
              .where(and(s.lead, gte(leads.createdAt, new Date(now.getTime() - 180 * 86_400_000))))
              .groupBy(leads.source)
              .orderBy(desc(count())),
            db.select({ m: monthOf(leads.createdAt), n: count() }).from(leads).where(and(s.lead, gte(leads.createdAt, sixMonthsAgo))).groupBy(monthOf(leads.createdAt)),
          ]);
          const byStatus = Object.fromEntries(funnel.map((r) => [r.status, r.n]));
          out.leads = {
            thisMonth: cur.n,
            lastMonth: prev.n,
            open: LEAD_STATUSES.filter((x) => !["won", "lost"].includes(x.key)).reduce((sum, x) => sum + (byStatus[x.key] ?? 0), 0),
            hot: 0,
            funnel: LEAD_STATUSES.map((x) => ({ key: x.key, label: x.label, n: byStatus[x.key] ?? 0 })),
            sources: sources.map((r) => ({ source: r.source ?? "Unknown", n: r.n, won: r.won })),
            trend: months.map((m) => trend.find((t) => t.m === m.key)?.n ?? 0),
          };
          const [hot] = await db
            .select({ n: count() })
            .from(leads)
            .where(and(s.lead, eq(leads.temperature, "hot"), inArray(leads.status, ["new", "contacted", "qualified", "visit_scheduled", "visited", "negotiation"])));
          out.leads.hot = hot.n;
        })()
      );
    }

    if (can(p, "visits")) {
      jobs.push(
        (async () => {
          const [[week], [doneMonth], upcoming] = await Promise.all([
            db.select({ n: count() }).from(siteVisits).where(and(s.visit, gte(siteVisits.scheduledAt, weekStart), lt(siteVisits.scheduledAt, weekEnd), inArray(siteVisits.status, ["scheduled", "completed"]))),
            db.select({ n: count() }).from(siteVisits).where(and(s.visit, eq(siteVisits.status, "completed"), gte(siteVisits.scheduledAt, thisMonth))),
            db
              .select({ id: siteVisits.id, scheduledAt: siteVisits.scheduledAt, leadId: siteVisits.leadId, lead: leads.name, phone: leads.phone, project: projects.name, assignee: users.name, pickup: siteVisits.pickup })
              .from(siteVisits)
              .innerJoin(leads, eq(leads.id, siteVisits.leadId))
              .leftJoin(projects, eq(projects.id, siteVisits.projectId))
              .leftJoin(users, eq(users.id, siteVisits.assignedTo))
              .where(and(s.visit, eq(siteVisits.status, "scheduled"), gte(siteVisits.scheduledAt, new Date(now.getTime() - 2 * 3_600_000))))
              .orderBy(asc(siteVisits.scheduledAt))
              .limit(6),
          ]);
          out.visits = { thisWeek: week.n, completedThisMonth: doneMonth.n, upcoming };
        })()
      );
    }

    if (can(p, "followups")) {
      jobs.push(
        (async () => {
          const due = await db
            .select({ id: followUps.id, type: followUps.type, dueAt: followUps.dueAt, notes: followUps.notes, leadId: followUps.leadId, lead: leads.name, phone: leads.phone, customerId: followUps.customerId, customer: customers.name })
            .from(followUps)
            .leftJoin(leads, eq(leads.id, followUps.leadId))
            .leftJoin(customers, eq(customers.id, followUps.customerId))
            .where(and(s.followUp, eq(followUps.status, "pending"), lte(followUps.dueAt, endOfToday)))
            .orderBy(asc(followUps.dueAt))
            .limit(8);
          const [{ n }] = await db.select({ n: count() }).from(followUps).where(and(s.followUp, eq(followUps.status, "pending"), lte(followUps.dueAt, endOfToday)));
          out.followUps = { due, total: n, overdue: due.filter((f) => new Date(f.dueAt) < new Date(new Date().setHours(0, 0, 0, 0))).length };
        })()
      );
    }

    if (can(p, "bookings")) {
      jobs.push(
        (async () => {
          const [[cur], [prev], trend, recent, [collected], [overdue]] = await Promise.all([
            db.select({ n: count(), v: total(bookings.agreementValue) }).from(bookings).where(and(s.booking, live, gte(bookings.bookingDate, ymd(thisMonth)))),
            db.select({ n: count(), v: total(bookings.agreementValue) }).from(bookings).where(and(s.booking, live, gte(bookings.bookingDate, ymd(lastMonth)), lt(bookings.bookingDate, ymd(thisMonth)))),
            db
              .select({ m: monthOf(bookings.bookingDate), n: count(), v: total(bookings.agreementValue) })
              .from(bookings)
              .where(and(s.booking, live, gte(bookings.bookingDate, ymd(sixMonthsAgo))))
              .groupBy(monthOf(bookings.bookingDate)),
            db
              .select({ id: bookings.id, bookingNo: bookings.bookingNo, bookingDate: bookings.bookingDate, value: bookings.agreementValue, status: bookings.status, customer: customers.name, project: projects.name, tower: units.tower, unitNo: units.unitNo, configuration: units.configuration })
              .from(bookings)
              .innerJoin(customers, eq(customers.id, bookings.customerId))
              .innerJoin(projects, eq(projects.id, bookings.projectId))
              .innerJoin(units, eq(units.id, bookings.unitId))
              .where(s.booking)
              .orderBy(desc(bookings.bookingDate), desc(bookings.createdAt))
              .limit(5),
            db.select({ v: total(payments.paidAmount) }).from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).where(and(s.booking, gte(payments.paidAt, ymd(thisMonth)))),
            db
              .select({ v: sql`coalesce(sum(${payments.amount} - ${payments.paidAmount}), 0)`.mapWith(Number) })
              .from(payments)
              .innerJoin(bookings, eq(bookings.id, payments.bookingId))
              .where(and(s.booking, live, lt(payments.dueDate, ymd(now)), sql`${payments.paidAmount} < ${payments.amount}`)),
          ]);
          out.bookings = {
            thisMonth: cur,
            lastMonth: prev,
            trend: months.map((m) => trend.find((t) => t.m === m.key)?.v ?? 0),
            trendCount: months.map((m) => trend.find((t) => t.m === m.key)?.n ?? 0),
            recent,
            collectedThisMonth: collected.v,
            overdue: overdue.v,
          };
        })()
      );
    }

    if (can(p, "properties")) {
      jobs.push(
        db
          .select({
            id: projects.id,
            name: projects.name,
            total: count(),
            available: sql`count(*) filter (where ${units.status} = 'available')`.mapWith(Number),
            hold: sql`count(*) filter (where ${units.status} in ('hold','blocked'))`.mapWith(Number),
            booked: sql`count(*) filter (where ${units.status} = 'booked')`.mapWith(Number),
            sold: sql`count(*) filter (where ${units.status} = 'sold')`.mapWith(Number),
          })
          .from(units)
          .innerJoin(projects, eq(projects.id, units.projectId))
          .groupBy(projects.id, projects.name)
          .orderBy(asc(projects.name))
          .then((rows) => (out.inventory = rows))
      );
    }

    await Promise.all(jobs);
    return c.json(out);
  })

  .get("/reports", perm("reports"), feature("reports"), async (c) => {
    const ctx = c.get("ctx");
    const db = ctx.db;
    const n = [3, 6, 12].includes(Number(c.req.query("months"))) ? Number(c.req.query("months")) : 6;
    const months = monthKeys(n);
    const since = monthStart(-(n - 1));
    const sinceDay = ymd(since);
    const today = ymd(new Date());

    const [funnelRows, sourceRows, sourceVisits, agentLeads, agentVisits, agentBookings, agentFollowUps, mLeads, mVisits, mBookings, mCollections, projectRows, projectBookings, lostRows, aging] = await Promise.all([
      db.select({ status: leads.status, n: count() }).from(leads).where(gte(leads.createdAt, since)).groupBy(leads.status),
      db
        .select({ source: leads.source, n: count(), won: sql`count(*) filter (where ${leads.status} = 'won')`.mapWith(Number), lost: sql`count(*) filter (where ${leads.status} = 'lost')`.mapWith(Number) })
        .from(leads)
        .where(gte(leads.createdAt, since))
        .groupBy(leads.source),
      db
        .select({ source: leads.source, n: sql`count(distinct ${siteVisits.leadId})`.mapWith(Number) })
        .from(siteVisits)
        .innerJoin(leads, eq(leads.id, siteVisits.leadId))
        .where(and(gte(leads.createdAt, since), eq(siteVisits.status, "completed")))
        .groupBy(leads.source),
      db.select({ id: leads.assignedTo, n: count(), won: sql`count(*) filter (where ${leads.status} = 'won')`.mapWith(Number) }).from(leads).where(gte(leads.createdAt, since)).groupBy(leads.assignedTo),
      db.select({ id: siteVisits.assignedTo, n: count() }).from(siteVisits).where(and(eq(siteVisits.status, "completed"), gte(siteVisits.scheduledAt, since))).groupBy(siteVisits.assignedTo),
      db.select({ id: bookings.salespersonId, n: count(), v: total(bookings.agreementValue) }).from(bookings).where(and(live, gte(bookings.bookingDate, sinceDay))).groupBy(bookings.salespersonId),
      db.select({ id: followUps.assignedTo, n: count() }).from(followUps).where(and(eq(followUps.status, "done"), gte(followUps.completedAt, since))).groupBy(followUps.assignedTo),
      db.select({ m: monthOf(leads.createdAt), n: count() }).from(leads).where(gte(leads.createdAt, since)).groupBy(monthOf(leads.createdAt)),
      db.select({ m: monthOf(siteVisits.scheduledAt), n: count() }).from(siteVisits).where(and(eq(siteVisits.status, "completed"), gte(siteVisits.scheduledAt, since))).groupBy(monthOf(siteVisits.scheduledAt)),
      db.select({ m: monthOf(bookings.bookingDate), n: count(), v: total(bookings.agreementValue) }).from(bookings).where(and(live, gte(bookings.bookingDate, sinceDay))).groupBy(monthOf(bookings.bookingDate)),
      db.select({ m: monthOf(payments.paidAt), v: total(payments.paidAmount) }).from(payments).where(gte(payments.paidAt, sinceDay)).groupBy(monthOf(payments.paidAt)),
      db
        .select({
          id: projects.id,
          name: projects.name,
          total: count(),
          available: sql`count(*) filter (where ${units.status} = 'available')`.mapWith(Number),
          booked: sql`count(*) filter (where ${units.status} in ('booked','sold'))`.mapWith(Number),
          unsoldValue: sql`coalesce(sum(${units.price}) filter (where ${units.status} in ('available','hold')), 0)`.mapWith(Number),
        })
        .from(units)
        .innerJoin(projects, eq(projects.id, units.projectId))
        .groupBy(projects.id, projects.name),
      db.select({ id: bookings.projectId, n: count(), v: total(bookings.agreementValue) }).from(bookings).where(live).groupBy(bookings.projectId),
      db.select({ reason: leads.lostReason, n: count() }).from(leads).where(and(eq(leads.status, "lost"), gte(leads.createdAt, since))).groupBy(leads.lostReason),
      db
        .select({
          b0: sql`coalesce(sum(${payments.amount} - ${payments.paidAmount}) filter (where ${payments.dueDate} >= current_date - 30), 0)`.mapWith(Number),
          b30: sql`coalesce(sum(${payments.amount} - ${payments.paidAmount}) filter (where ${payments.dueDate} < current_date - 30 and ${payments.dueDate} >= current_date - 60), 0)`.mapWith(Number),
          b60: sql`coalesce(sum(${payments.amount} - ${payments.paidAmount}) filter (where ${payments.dueDate} < current_date - 60 and ${payments.dueDate} >= current_date - 90), 0)`.mapWith(Number),
          b90: sql`coalesce(sum(${payments.amount} - ${payments.paidAmount}) filter (where ${payments.dueDate} < current_date - 90), 0)`.mapWith(Number),
        })
        .from(payments)
        .innerJoin(bookings, eq(bookings.id, payments.bookingId))
        .where(and(live, lt(payments.dueDate, today), sql`${payments.paidAmount} < ${payments.amount}`)),
    ]);

    const people = await db.select({ id: users.id, name: users.name, designation: users.designation }).from(users).where(eq(users.isActive, true));
    const find = (rows, id) => rows.find((r) => r.id === id);
    const agents = people
      .map((u) => ({
        id: u.id,
        name: u.name,
        designation: u.designation,
        leads: find(agentLeads, u.id)?.n ?? 0,
        won: find(agentLeads, u.id)?.won ?? 0,
        followUps: find(agentFollowUps, u.id)?.n ?? 0,
        visits: find(agentVisits, u.id)?.n ?? 0,
        bookings: find(agentBookings, u.id)?.n ?? 0,
        value: find(agentBookings, u.id)?.v ?? 0,
      }))
      .filter((a) => a.leads || a.visits || a.bookings || a.followUps)
      .sort((a, b) => b.value - a.value || b.bookings - a.bookings || b.leads - a.leads);

    const byStatus = Object.fromEntries(funnelRows.map((r) => [r.status, r.n]));
    const totalLeads = funnelRows.reduce((sum, r) => sum + r.n, 0);
    // Cumulative funnel: a lead in negotiation has also been contacted, qualified and visited.
    const reached = (keys) => keys.reduce((sum, k) => sum + (byStatus[k] ?? 0), 0);
    const funnel = [
      { label: "Leads", n: totalLeads },
      { label: "Contacted", n: reached(["contacted", "qualified", "visit_scheduled", "visited", "negotiation", "won"]) },
      { label: "Qualified", n: reached(["qualified", "visit_scheduled", "visited", "negotiation", "won"]) },
      { label: "Site visit", n: reached(["visited", "negotiation", "won"]) },
      { label: "Negotiation", n: reached(["negotiation", "won"]) },
      { label: "Booked", n: reached(["won"]) },
    ];

    return c.json({
      months: n,
      totals: {
        leads: totalLeads,
        won: byStatus.won ?? 0,
        lost: byStatus.lost ?? 0,
        conversion: totalLeads ? (byStatus.won ?? 0) / totalLeads : 0,
        bookingValue: mBookings.reduce((sum, r) => sum + r.v, 0),
        bookings: mBookings.reduce((sum, r) => sum + r.n, 0),
        collected: mCollections.reduce((sum, r) => sum + r.v, 0),
        visits: mVisits.reduce((sum, r) => sum + r.n, 0),
      },
      funnel,
      sources: sourceRows
        .map((r) => ({ source: r.source ?? "Unknown", leads: r.n, visited: sourceVisits.find((v) => v.source === r.source)?.n ?? 0, won: r.won, lost: r.lost, conversion: r.n ? r.won / r.n : 0 }))
        .sort((a, b) => b.leads - a.leads),
      agents,
      monthly: months.map((m) => ({
        month: m.label,
        leads: mLeads.find((r) => r.m === m.key)?.n ?? 0,
        visits: mVisits.find((r) => r.m === m.key)?.n ?? 0,
        bookings: mBookings.find((r) => r.m === m.key)?.n ?? 0,
        value: mBookings.find((r) => r.m === m.key)?.v ?? 0,
        collected: mCollections.find((r) => r.m === m.key)?.v ?? 0,
      })),
      projects: projectRows
        .map((p) => ({ ...p, sold: p.booked, sellThrough: p.total ? p.booked / p.total : 0, bookingValue: find(projectBookings, p.id)?.v ?? 0 }))
        .sort((a, b) => b.bookingValue - a.bookingValue),
      lostReasons: lostRows.map((r) => ({ reason: r.reason ?? "Not recorded", n: r.n })).sort((a, b) => b.n - a.n),
      aging: aging[0],
    });
  });
