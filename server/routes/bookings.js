import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, desc, eq, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { schema } from "@/lib/db";
import { BOOKING_STATUSES, PAYMENT_MODES, PAYMENT_PLANS } from "@/lib/realestate";
import { assertOwned, f, fail, findOr404, idParam, logActivity, ownOnly, parse, perm, pick } from "@/server/http";

const { bookings, payments, customers, units, projects, users, leads, parkingSlots } = schema;

// Allots free slots of the booking's project to it. Refuses slots that are taken, blocked or elsewhere.
async function allotParking(tx, booking, ids) {
  if (!ids?.length) return [];
  const unique = [...new Set(ids)];
  const rows = await tx.select().from(parkingSlots).where(inArray(parkingSlots.id, unique));
  if (rows.length !== unique.length) fail(400, "A parking slot doesn't exist in this workspace.");
  for (const s of rows) {
    if (s.projectId !== booking.projectId) fail(400, `Parking ${s.code} belongs to another project`);
    if (s.status !== "available") fail(409, `Parking ${s.code} is ${s.status}`);
  }
  await tx.update(parkingSlots).set({ status: "allotted", bookingId: booking.id }).where(inArray(parkingSlots.id, unique));
  return rows;
}

const releaseParking = (tx, bookingId) => tx.update(parkingSlots).set({ status: "available", bookingId: null }).where(eq(parkingSlots.bookingId, bookingId));

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addMonths = (date, m) => {
  const d = new Date(`${date}T00:00:00`);
  d.setMonth(d.getMonth() + m);
  return ymd(d);
};

const paidTotals = (db) =>
  db
    .select({
      bookingId: payments.bookingId,
      scheduled: sql`coalesce(sum(${payments.amount}), 0)`.mapWith(Number).as("scheduled"),
      paid: sql`coalesce(sum(${payments.paidAmount}), 0)`.mapWith(Number).as("paid"),
      overdue: sql`coalesce(sum(${payments.amount} - ${payments.paidAmount}) filter (where ${payments.dueDate} < current_date and ${payments.paidAmount} < ${payments.amount}), 0)`.mapWith(Number).as("overdue"),
    })
    .from(payments)
    .groupBy(payments.bookingId)
    .as("pt");

const scoped = (c) => (ownOnly(c) ? eq(bookings.salespersonId, c.get("ctx").user.id) : undefined);

async function loadBooking(c, id) {
  const ctx = c.get("ctx");
  return findOr404(ctx.db, bookings, id, (cond) => and(cond, scoped(c)));
}

async function nextBookingNo(db) {
  const [{ n }] = await db.select({ n: sql`count(*)`.mapWith(Number) }).from(bookings);
  return `EST-${1001 + n}`;
}

export const bookingRoutes = new Hono()
  .get("/", perm("bookings"), async (c) => {
    const ctx = c.get("ctx");
    const q = c.req.query("q")?.trim();
    const status = c.req.query("status");
    const project = c.req.query("project");
    const pt = paidTotals(ctx.db);
    const rows = await ctx.db
      .select({
        ...pick(bookings, ["id", "bookingNo", "bookingDate", "agreementValue", "discount", "status", "customerId", "projectId"]),
        customer: customers.name,
        customerPhone: customers.phone,
        project: projects.name,
        tower: units.tower,
        unitNo: units.unitNo,
        configuration: units.configuration,
        salesperson: users.name,
        scheduled: pt.scheduled,
        paid: pt.paid,
        overdue: pt.overdue,
      })
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .innerJoin(projects, eq(projects.id, bookings.projectId))
      .innerJoin(units, eq(units.id, bookings.unitId))
      .leftJoin(users, eq(users.id, bookings.salespersonId))
      .leftJoin(pt, eq(pt.bookingId, bookings.id))
      .where(
        and(
          scoped(c),
          status ? eq(bookings.status, status) : undefined,
          project ? eq(bookings.projectId, project) : undefined,
          q ? or(ilike(customers.name, `%${q}%`), ilike(bookings.bookingNo, `%${q}%`), ilike(units.unitNo, `%${q}%`)) : undefined
        )
      )
      .orderBy(desc(bookings.bookingDate), desc(bookings.createdAt))
      .limit(500);
    const list = rows.map((r) => ({ ...r, scheduled: r.scheduled ?? 0, paid: r.paid ?? 0, overdue: r.overdue ?? 0 }));
    const live = list.filter((r) => r.status !== "cancelled");
    return c.json({
      rows: list,
      summary: {
        count: live.length,
        value: live.reduce((s, r) => s + r.agreementValue, 0),
        collected: live.reduce((s, r) => s + r.paid, 0),
        outstanding: live.reduce((s, r) => s + Math.max(0, r.agreementValue - r.paid), 0),
        overdue: live.reduce((s, r) => s + r.overdue, 0),
      },
    });
  })

  .get("/meta", perm("bookings"), (c) =>
    c.json({ plans: Object.entries(PAYMENT_PLANS).map(([key, p]) => ({ key, ...p })), modes: PAYMENT_MODES, statuses: BOOKING_STATUSES })
  )

  // Installments falling due: ?range=overdue|30d
  .get("/collections", perm("bookings"), async (c) => {
    const ctx = c.get("ctx");
    const range = c.req.query("range") ?? "overdue";
    const today = ymd(new Date());
    const in30 = ymd(new Date(Date.now() + 30 * 86_400_000));
    const rows = await ctx.db
      .select({
        ...pick(payments, ["id", "label", "dueDate", "amount", "paidAmount", "bookingId"]),
        bookingNo: bookings.bookingNo,
        customer: customers.name,
        customerPhone: customers.phone,
        project: projects.name,
        unitNo: units.unitNo,
        tower: units.tower,
      })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .innerJoin(projects, eq(projects.id, bookings.projectId))
      .innerJoin(units, eq(units.id, bookings.unitId))
      .where(
        and(
          scoped(c),
          sql`${payments.paidAmount} < ${payments.amount}`,
          sql`${bookings.status} <> 'cancelled'`,
          range === "overdue" ? lt(payments.dueDate, today) : and(gte(payments.dueDate, today), lt(payments.dueDate, in30))
        )
      )
      .orderBy(asc(payments.dueDate))
      .limit(300);
    return c.json(rows);
  })

  .post("/", perm("bookings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(
      c,
      z.object({
        customerId: f.ref().refine((x) => x !== null, "Pick a customer"),
        unitId: f.ref().refine((x) => x !== null, "Pick a unit"),
        leadId: f.ref(),
        bookingDate: f.date().refine((x) => x !== null, "Pick the booking date"),
        agreementValue: f.money().refine((x) => x !== null && x > 0, "Enter the agreement value"),
        discount: f.money(),
        paymentPlan: f.oneOf([...Object.keys(PAYMENT_PLANS), "none"]),
        salespersonId: f.ref(),
        notes: f.text(2000),
        bookingAmountPaid: f.money(),
        bookingAmountMode: f.text(40),
        bookingAmountRef: f.text(80),
        parkingIds: z.array(z.uuid("Pick a valid parking slot")).max(10, "At most 10 parking slots").default([]),
      })
    );
    if (!v.salespersonId || ownOnly(c)) v.salespersonId = ctx.user.id;
    await assertOwned(ctx.db, [
      [customers, v.customerId],
      [units, v.unitId],
      [leads, v.leadId],
      [users, v.salespersonId],
    ]);
    const [unit] = await ctx.db.select().from(units).where(eq(units.id, v.unitId));
    if (!["available", "hold"].includes(unit.status)) fail(409, `Unit ${unit.tower ? unit.tower + "-" : ""}${unit.unitNo} is ${unit.status}`);

    const booking = await ctx.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(bookings)
        .values({
          orgId: ctx.org.id,
          bookingNo: await nextBookingNo(tx),
          customerId: v.customerId,
          unitId: unit.id,
          projectId: unit.projectId,
          leadId: v.leadId,
          bookingDate: v.bookingDate,
          agreementValue: v.agreementValue,
          discount: v.discount ?? 0,
          salespersonId: v.salespersonId,
          notes: v.notes,
        })
        .returning();
      await tx.update(units).set({ status: "booked" }).where(eq(units.id, unit.id));
      const parked = await allotParking(tx, row, v.parkingIds);

      if (v.paymentPlan !== "none") {
        const steps = PAYMENT_PLANS[v.paymentPlan].steps;
        let allocated = 0;
        const rows = steps.map((s, i) => {
          // The last installment takes the rounding remainder so the schedule adds up exactly.
          const amount = i === steps.length - 1 ? v.agreementValue - allocated : Math.round((v.agreementValue * s.pct) / 100);
          allocated += amount;
          return { orgId: ctx.org.id, bookingId: row.id, label: s.label, dueDate: addMonths(v.bookingDate, s.months), amount };
        });
        if (v.bookingAmountPaid) {
          rows[0].paidAmount = Math.min(v.bookingAmountPaid, rows[0].amount);
          rows[0].paidAt = v.bookingDate;
          rows[0].mode = v.bookingAmountMode;
          rows[0].reference = v.bookingAmountRef;
        }
        await tx.insert(payments).values(rows);
      }

      // The lead behind it is won and linked to the customer.
      const leadId = v.leadId ?? (await tx.select({ id: leads.id }).from(leads).where(eq(leads.customerId, v.customerId)).limit(1))[0]?.id;
      const what = `Booked unit ${unit.tower ? unit.tower + "-" : ""}${unit.unitNo}${parked.length ? ` with parking ${parked.map((p) => p.code).join(", ")}` : ""} (${row.bookingNo})`;
      if (leadId) {
        await tx.update(leads).set({ status: "won", customerId: v.customerId }).where(eq(leads.id, leadId));
        await logActivity(tx, ctx, { leadId, customerId: v.customerId, kind: "booking", message: what });
      } else {
        await logActivity(tx, ctx, { customerId: v.customerId, kind: "booking", message: what });
      }
      return row;
    });
    return c.json(booking, 201);
  })

  .get("/:id", perm("bookings"), async (c) => {
    const ctx = c.get("ctx");
    const booking = await loadBooking(c, idParam(c));
    const sales = alias(users, "sales");
    const [[meta], schedule] = await Promise.all([
      ctx.db
        .select({
          customer: customers.name,
          customerPhone: customers.phone,
          customerEmail: customers.email,
          customerPan: customers.pan,
          project: projects.name,
          locality: projects.locality,
          tower: units.tower,
          unitNo: units.unitNo,
          floor: units.floor,
          configuration: units.configuration,
          areaSqft: units.areaSqft,
          listPrice: units.price,
          salesperson: sales.name,
        })
        .from(bookings)
        .innerJoin(customers, eq(customers.id, bookings.customerId))
        .innerJoin(projects, eq(projects.id, bookings.projectId))
        .innerJoin(units, eq(units.id, bookings.unitId))
        .leftJoin(sales, eq(sales.id, bookings.salespersonId))
        .where(eq(bookings.id, booking.id)),
      ctx.db.select().from(payments).where(eq(payments.bookingId, booking.id)).orderBy(asc(payments.dueDate), asc(payments.createdAt)),
    ]);
    const parking = await ctx.db
      .select(pick(parkingSlots, ["id", "level", "code", "type", "price"]))
      .from(parkingSlots)
      .where(eq(parkingSlots.bookingId, booking.id))
      .orderBy(asc(parkingSlots.level), asc(parkingSlots.code));
    return c.json({ ...booking, ...meta, payments: schedule, parking });
  })

  .patch("/:id", perm("bookings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const booking = await loadBooking(c, idParam(c));
    const v = await parse(
      c,
      z.object({
        status: f.oneOf(BOOKING_STATUSES.map((s) => s.key)).optional(),
        notes: f.text(2000).optional(),
        discount: f.money().optional(),
        agreementValue: f.money().optional(),
      })
    );
    if (booking.status === "cancelled" && v.status && v.status !== "cancelled") fail(409, "A cancelled booking can't be reopened. Create a new booking.");
    const row = await ctx.db.transaction(async (tx) => {
      const [updated] = await tx.update(bookings).set(v).where(eq(bookings.id, booking.id)).returning();
      if (v.status && v.status !== booking.status) {
        const unitStatus = { cancelled: "available", registered: "sold", booked: "booked", agreement: "booked" }[v.status];
        await tx.update(units).set({ status: unitStatus }).where(eq(units.id, booking.unitId));
        if (v.status === "cancelled") await releaseParking(tx, booking.id);
        if (v.status === "cancelled" && booking.leadId) await tx.update(leads).set({ status: "negotiation" }).where(eq(leads.id, booking.leadId));
        await logActivity(tx, ctx, { customerId: booking.customerId, leadId: booking.leadId, kind: "booking", message: `Booking ${booking.bookingNo}: ${BOOKING_STATUSES.find((s) => s.key === v.status).label.toLowerCase()}` });
      }
      return updated;
    });
    return c.json(row);
  })

  // Allot more parking to an existing booking, or release a slot from it.
  .post("/:id/parking", perm("bookings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const booking = await loadBooking(c, idParam(c));
    if (booking.status === "cancelled") fail(409, "This booking is cancelled");
    const { parkingIds } = await parse(c, z.object({ parkingIds: z.array(z.uuid("Pick a valid parking slot")).min(1, "Pick a slot").max(10) }));
    const parked = await ctx.db.transaction(async (tx) => {
      const rows = await allotParking(tx, booking, parkingIds);
      await logActivity(tx, ctx, { customerId: booking.customerId, kind: "booking", message: `Parking ${rows.map((p) => p.code).join(", ")} allotted to ${booking.bookingNo}` });
      return rows;
    });
    return c.json({ ok: true, allotted: parked.map((p) => p.code) }, 201);
  })

  .delete("/:id/parking/:slotId", perm("bookings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const booking = await loadBooking(c, idParam(c));
    const slotId = c.req.param("slotId");
    if (!z.uuid().safeParse(slotId).success) fail(404, "Not found");
    const [slot] = await ctx.db
      .update(parkingSlots)
      .set({ status: "available", bookingId: null })
      .where(and(eq(parkingSlots.id, slotId), eq(parkingSlots.bookingId, booking.id)))
      .returning();
    if (!slot) fail(404, "That slot isn't allotted to this booking");
    await logActivity(ctx.db, ctx, { customerId: booking.customerId, kind: "booking", message: `Parking ${slot.code} released from ${booking.bookingNo}` });
    return c.json({ ok: true });
  })

  .post("/:id/payments", perm("bookings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const booking = await loadBooking(c, idParam(c));
    const v = await parse(
      c,
      z.object({
        label: f.required("Name the installment", 120),
        dueDate: f.date().refine((x) => x !== null, "Pick the due date"),
        amount: f.money().refine((x) => x !== null && x > 0, "Enter the amount"),
      })
    );
    const [row] = await ctx.db.insert(payments).values({ ...v, orgId: ctx.org.id, bookingId: booking.id }).returning();
    return c.json(row, 201);
  })

  // Record money received against an installment (or edit it).
  .patch("/payments/:id", perm("bookings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const payment = await findOr404(ctx.db, payments, idParam(c));
    await loadBooking(c, payment.bookingId);
    const v = await parse(
      c,
      z.object({
        label: f.required("Name the installment", 120).optional(),
        dueDate: f.date().optional(),
        amount: f.money().optional(),
        paidAmount: f.money().optional(),
        paidAt: f.date().optional(),
        mode: f.text(40).optional(),
        reference: f.text(80).optional(),
      })
    );
    const amount = v.amount ?? payment.amount;
    if ((v.paidAmount ?? payment.paidAmount) > amount) fail(400, "Received is more than the installment amount");
    if (v.paidAmount && !v.paidAt && !payment.paidAt) v.paidAt = ymd(new Date());
    if (v.paidAmount === 0 || v.paidAmount === null) Object.assign(v, { paidAmount: 0, paidAt: null });
    const [row] = await ctx.db.update(payments).set(v).where(eq(payments.id, payment.id)).returning();
    if (v.paidAmount && v.paidAmount !== payment.paidAmount) {
      const [b] = await ctx.db.select({ customerId: bookings.customerId, bookingNo: bookings.bookingNo }).from(bookings).where(eq(bookings.id, payment.bookingId));
      await logActivity(ctx.db, ctx, { customerId: b.customerId, kind: "payment", message: `Payment received for ${b.bookingNo} · ${payment.label}: ₹${v.paidAmount.toLocaleString("en-IN")}` });
    }
    return c.json(row);
  })

  .delete("/payments/:id", perm("bookings", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const payment = await findOr404(ctx.db, payments, idParam(c));
    await loadBooking(c, payment.bookingId);
    if (payment.paidAmount > 0) fail(409, "This installment has money recorded against it. Clear the receipt first.");
    await ctx.db.delete(payments).where(eq(payments.id, payment.id));
    return c.json({ ok: true });
  });
