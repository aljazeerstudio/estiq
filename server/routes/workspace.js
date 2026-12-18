import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, eq, ilike, isNull, lt, lte, or, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/plans";
import { f, ownOnly, parse, perm } from "@/server/http";

const { organizations, users, projects, departments, roles, leads, customers, bookings, followUps, waMessages } = schema;

export const workspaceRoutes = new Hono()
  .get("/settings", (c) => {
    const { org } = c.get("ctx");
    return c.json({ id: org.id, name: org.name, city: org.city, phone: org.phone, email: org.email, reraNumber: org.reraNumber, currency: org.currency });
  })

  .patch("/settings", perm("settings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(
      c,
      z.object({
        name: f.required("Enter the company name", 120),
        city: f.text(80),
        phone: f.phone(),
        email: f.email(),
        reraNumber: f.text(80),
        currency: f.oneOf(["INR", "USD", "AED", "GBP", "EUR"]),
      })
    );
    await ctx.db.update(organizations).set(v).where(eq(organizations.id, ctx.org.id));
    return c.json({ ok: true });
  })

  // Lookups for pickers across the app.
  .get("/options", async (c) => {
    const ctx = c.get("ctx");
    const [people, projectRows, deptRows, roleRows] = await Promise.all([
      ctx.db.select({ id: users.id, name: users.name }).from(users).where(eq(users.isActive, true)).orderBy(asc(users.name)),
      ctx.db.select({ id: projects.id, name: projects.name, locality: projects.locality }).from(projects).orderBy(asc(projects.name)),
      ctx.db.select({ id: departments.id, name: departments.name }).from(departments).orderBy(asc(departments.name)),
      ctx.db.select({ id: roles.id, name: roles.name }).from(roles).orderBy(asc(roles.name)),
    ]);
    return c.json({ users: people, projects: projectRows, departments: deptRows, roles: roleRows });
  })

  // Counts for the sidebar badges.
  .get("/badges", async (c) => {
    const ctx = c.get("ctx");
    const mine = ownOnly(c);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const out = {};
    const tasks = [];
    if (can(ctx.permissions, "leads")) {
      tasks.push(
        ctx.db
          .select({ n: sql`count(*)`.mapWith(Number) })
          .from(leads)
          .where(and(eq(leads.status, "new"), mine ? eq(leads.assignedTo, ctx.user.id) : undefined))
          .then(([r]) => (out.leads = r.n))
      );
    }
    if (can(ctx.permissions, "followups")) {
      tasks.push(
        ctx.db
          .select({ n: sql`count(*)`.mapWith(Number) })
          .from(followUps)
          .where(and(eq(followUps.status, "pending"), lte(followUps.dueAt, endOfToday), mine ? eq(followUps.assignedTo, ctx.user.id) : undefined))
          .then(([r]) => (out.followups = r.n))
      );
    }
    if (can(ctx.permissions, "whatsapp") && hasFeature(ctx.org.plan, "whatsapp")) {
      tasks.push(
        ctx.db
          .select({ n: sql`count(distinct ${waMessages.leadId})`.mapWith(Number) })
          .from(waMessages)
          .innerJoin(leads, eq(leads.id, waMessages.leadId))
          .where(and(eq(waMessages.direction, "in"), isNull(waMessages.readAt), lt(waMessages.createdAt, new Date()), mine ? eq(leads.assignedTo, ctx.user.id) : undefined))
          .then(([r]) => (out.whatsapp = r.n))
      );
    }
    await Promise.all(tasks);
    return c.json(out);
  })

  // Ctrl+K search across what this user may see.
  .get("/search", async (c) => {
    const ctx = c.get("ctx");
    const q = (c.req.query("q") ?? "").trim();
    if (q.length < 2) return c.json([]);
    const like = `%${q}%`;
    const mine = ownOnly(c);
    const results = [];
    const jobs = [];
    if (can(ctx.permissions, "leads")) {
      jobs.push(
        ctx.db
          .select({ id: leads.id, name: leads.name, phone: leads.phone, status: leads.status })
          .from(leads)
          .where(and(or(ilike(leads.name, like), ilike(leads.phone, like), ilike(leads.email, like)), mine ? eq(leads.assignedTo, ctx.user.id) : undefined))
          .limit(6)
          .then((rows) => rows.forEach((r) => results.push({ type: "Lead", id: r.id, label: r.name, sub: r.phone, href: `/leads/${r.id}` })))
      );
    }
    if (can(ctx.permissions, "customers")) {
      jobs.push(
        ctx.db
          .select({ id: customers.id, name: customers.name, phone: customers.phone })
          .from(customers)
          .where(and(or(ilike(customers.name, like), ilike(customers.phone, like), ilike(customers.email, like)), mine ? eq(customers.ownerId, ctx.user.id) : undefined))
          .limit(5)
          .then((rows) => rows.forEach((r) => results.push({ type: "Customer", id: r.id, label: r.name, sub: r.phone, href: `/customers/${r.id}` })))
      );
    }
    if (can(ctx.permissions, "properties")) {
      jobs.push(
        ctx.db
          .select({ id: projects.id, name: projects.name, locality: projects.locality })
          .from(projects)
          .where(or(ilike(projects.name, like), ilike(projects.locality, like)))
          .limit(4)
          .then((rows) => rows.forEach((r) => results.push({ type: "Project", id: r.id, label: r.name, sub: r.locality, href: `/properties/${r.id}` })))
      );
    }
    if (can(ctx.permissions, "bookings")) {
      jobs.push(
        ctx.db
          .select({ id: bookings.id, no: bookings.bookingNo, customer: customers.name })
          .from(bookings)
          .innerJoin(customers, eq(customers.id, bookings.customerId))
          .where(and(or(ilike(bookings.bookingNo, like), ilike(customers.name, like)), mine ? eq(bookings.salespersonId, ctx.user.id) : undefined))
          .limit(4)
          .then((rows) => rows.forEach((r) => results.push({ type: "Booking", id: r.id, label: r.no, sub: r.customer, href: `/bookings/${r.id}` })))
      );
    }
    await Promise.all(jobs);
    const order = ["Lead", "Customer", "Booking", "Project"];
    return c.json(results.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)));
  });
