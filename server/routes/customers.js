import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { assertOwned, f, fail, findOr404, idParam, ownOnly, parse, perm, pick } from "@/server/http";

const { customers, bookings, payments, projects, units, users, activities, leads, followUps } = schema;

const customerSchema = z.object({
  name: f.required("Enter the customer's name", 120),
  phone: f.phone(),
  email: f.email(),
  address: f.text(400),
  city: f.text(80),
  pan: z.preprocess(
    (v) => (v == null || String(v).trim() === "" ? null : String(v).trim().toUpperCase()),
    z.string().regex(/^[A-Z]{5}\d{4}[A-Z]$/, "Enter a valid PAN, like ABCDE1234F").nullable()
  ),
  occupation: f.text(80),
  notes: f.text(4000),
  ownerId: f.ref(),
});

const scoped = (c, cond) => (ownOnly(c) ? and(cond, eq(customers.ownerId, c.get("ctx").user.id)) : cond);

export const customerRoutes = new Hono()
  .get("/", perm("customers"), async (c) => {
    const ctx = c.get("ctx");
    const q = c.req.query("q")?.trim();
    const totals = ctx.db
      .select({
        customerId: bookings.customerId,
        count: sql`count(*) filter (where ${bookings.status} <> 'cancelled')`.mapWith(Number).as("count"),
        value: sql`coalesce(sum(${bookings.agreementValue}) filter (where ${bookings.status} <> 'cancelled'), 0)`.mapWith(Number).as("value"),
      })
      .from(bookings)
      .groupBy(bookings.customerId)
      .as("bt");
    const rows = await ctx.db
      .select({ ...pick(customers, ["id", "name", "phone", "email", "city", "occupation", "createdAt"]), owner: users.name, bookings: totals.count, value: totals.value })
      .from(customers)
      .leftJoin(users, eq(users.id, customers.ownerId))
      .leftJoin(totals, eq(totals.customerId, customers.id))
      .where(and(ownOnly(c) ? eq(customers.ownerId, ctx.user.id) : undefined, q ? or(ilike(customers.name, `%${q}%`), ilike(customers.phone, `%${q}%`), ilike(customers.email, `%${q}%`)) : undefined))
      .orderBy(desc(customers.createdAt))
      .limit(500);
    return c.json(rows.map((r) => ({ ...r, bookings: r.bookings ?? 0, value: r.value ?? 0 })));
  })

  .post("/", perm("customers", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(c, customerSchema);
    if (ownOnly(c) || !v.ownerId) v.ownerId = ctx.user.id;
    await assertOwned(ctx.db, [[users, v.ownerId]]);
    const [row] = await ctx.db.insert(customers).values({ ...v, orgId: ctx.org.id }).returning();
    return c.json(row, 201);
  })

  .get("/:id", perm("customers"), async (c) => {
    const ctx = c.get("ctx");
    const customer = await findOr404(ctx.db, customers, idParam(c), (cond) => scoped(c, cond));
    const paid = ctx.db
      .select({
        bookingId: payments.bookingId,
        due: sql`coalesce(sum(${payments.amount}), 0)`.mapWith(Number).as("due"),
        paid: sql`coalesce(sum(${payments.paidAmount}), 0)`.mapWith(Number).as("paid"),
      })
      .from(payments)
      .groupBy(payments.bookingId)
      .as("pp");
    const [[owner], bookingRows, acts, leadRows, fus] = await Promise.all([
      customer.ownerId ? ctx.db.select({ name: users.name }).from(users).where(eq(users.id, customer.ownerId)) : [null],
      ctx.db
        .select({ ...pick(bookings, ["id", "bookingNo", "bookingDate", "agreementValue", "status"]), project: projects.name, tower: units.tower, unitNo: units.unitNo, configuration: units.configuration, scheduled: paid.due, paid: paid.paid })
        .from(bookings)
        .innerJoin(projects, eq(projects.id, bookings.projectId))
        .innerJoin(units, eq(units.id, bookings.unitId))
        .leftJoin(paid, eq(paid.bookingId, bookings.id))
        .where(eq(bookings.customerId, customer.id))
        .orderBy(desc(bookings.bookingDate)),
      ctx.db
        .select({ id: activities.id, kind: activities.kind, message: activities.message, createdAt: activities.createdAt, user: users.name })
        .from(activities)
        .leftJoin(users, eq(users.id, activities.userId))
        .where(eq(activities.customerId, customer.id))
        .orderBy(desc(activities.createdAt))
        .limit(50),
      ctx.db.select({ id: leads.id, name: leads.name, status: leads.status, source: leads.source, createdAt: leads.createdAt }).from(leads).where(eq(leads.customerId, customer.id)),
      ctx.db.select(pick(followUps, ["id", "type", "dueAt", "status", "notes", "outcome"])).from(followUps).where(eq(followUps.customerId, customer.id)).orderBy(desc(followUps.dueAt)),
    ]);
    return c.json({ ...customer, owner: owner?.name ?? null, bookings: bookingRows.map((b) => ({ ...b, scheduled: b.scheduled ?? 0, paid: b.paid ?? 0 })), activities: acts, leads: leadRows, followUps: fus });
  })

  .patch("/:id", perm("customers", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const customer = await findOr404(ctx.db, customers, idParam(c), (cond) => scoped(c, cond));
    const v = await parse(c, customerSchema.partial());
    if (ownOnly(c) && v.ownerId && v.ownerId !== ctx.user.id) fail(403, "Your role can only work its own customers.");
    await assertOwned(ctx.db, [[users, v.ownerId]]);
    const [row] = await ctx.db.update(customers).set(v).where(eq(customers.id, customer.id)).returning();
    return c.json(row);
  })

  .delete("/:id", perm("customers", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const customer = await findOr404(ctx.db, customers, idParam(c), (cond) => scoped(c, cond));
    const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(bookings).where(eq(bookings.customerId, customer.id));
    if (n) fail(409, "This customer has bookings and can't be deleted");
    await ctx.db.delete(customers).where(eq(customers.id, customer.id));
    return c.json({ ok: true });
  });
