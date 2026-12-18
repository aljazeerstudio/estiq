import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { planOf } from "@/lib/plans";
import { PARKING_TYPES, PROJECT_STATUSES, PROJECT_TYPES, UNIT_STATUSES, levelCode } from "@/lib/realestate";
import { LAYOUTS } from "@/lib/layouts";
import { f, fail, findOr404, idParam, parse, perm, pick } from "@/server/http";

const { projects, units, bookings, leads, parkingSlots } = schema;

const projectSchema = z.object({
  name: f.required("Enter the project name", 120),
  code: f.text(12),
  type: f.oneOf(PROJECT_TYPES.map((t) => t.key)),
  status: f.oneOf(PROJECT_STATUSES.map((t) => t.key)),
  city: f.text(80),
  locality: f.text(120),
  address: f.text(400),
  reraNumber: f.text(80),
  possessionDate: f.date(),
  description: f.text(4000),
  amenities: z.preprocess(
    (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v ?? []),
    z.array(z.string().max(60)).max(40)
  ),
  layout: z
    .object({
      type: f.oneOf(LAYOUTS.map((l) => l.key), "Pick how the property is laid out"),
      podiumFloors: z.coerce.number().int().min(0).max(10).default(0),
      basements: z.coerce.number().int().min(0, "Basements can't be negative").max(5, "At most 5 basement levels").default(0),
      columns: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1).max(60).nullable()).default(null),
    })
    .optional(),
});

const parkingFields = {
  type: f.oneOf(PARKING_TYPES.map((t) => t.key), "Pick a parking type"),
  price: f.money(),
};

// Next free slot number on a level: B1-01, B1-02 … G-01 …
async function nextSlotNumbers(db, projectId, level, count) {
  const prefix = `${levelCode(level)}-`;
  const rows = await db.select({ code: parkingSlots.code }).from(parkingSlots).where(and(eq(parkingSlots.projectId, projectId), eq(parkingSlots.level, level)));
  const max = rows.reduce((m, r) => Math.max(m, r.code.startsWith(prefix) ? Number(r.code.slice(prefix.length)) || 0 : 0), 0);
  return Array.from({ length: count }, (_, i) => `${prefix}${String(max + i + 1).padStart(2, "0")}`);
}

const unitFields = {
  tower: z.preprocess((v) => (v == null ? "" : String(v).trim()), z.string().max(20)),
  unitNo: f.required("Enter the unit number", 20),
  floor: f.int(-5, 200),
  configuration: f.text(40),
  areaSqft: f.int(0, 1_000_000),
  price: f.money(),
  facing: f.text(30),
  status: f.oneOf(UNIT_STATUSES.map((s) => s.key)).optional(),
};

const statSql = (status) => sql`count(*) filter (where ${units.status} = ${status})`.mapWith(Number);

export const propertyRoutes = new Hono()
  .get("/projects", perm("properties"), async (c) => {
    const ctx = c.get("ctx");
    const stats = ctx.db
      .select({
        projectId: units.projectId,
        total: sql`count(*)`.mapWith(Number).as("total"),
        available: statSql("available").as("available"),
        hold: statSql("hold").as("hold"),
        booked: statSql("booked").as("booked"),
        sold: statSql("sold").as("sold"),
        blocked: statSql("blocked").as("blocked"),
        minPrice: sql`min(${units.price}) filter (where ${units.status} = 'available')`.mapWith(Number).as("min_price"),
        maxPrice: sql`max(${units.price})`.mapWith(Number).as("max_price"),
        inventoryValue: sql`coalesce(sum(${units.price}) filter (where ${units.status} in ('available','hold')), 0)`.mapWith(Number).as("inv_value"),
      })
      .from(units)
      .groupBy(units.projectId)
      .as("st");
    const rows = await ctx.db
      .select({
        project: projects,
        total: stats.total,
        available: stats.available,
        hold: stats.hold,
        booked: stats.booked,
        sold: stats.sold,
        blocked: stats.blocked,
        minPrice: stats.minPrice,
        maxPrice: stats.maxPrice,
        inventoryValue: stats.inventoryValue,
      })
      .from(projects)
      .leftJoin(stats, eq(stats.projectId, projects.id))
      .orderBy(asc(projects.name));
    const plan = planOf(ctx.org.plan);
    return c.json({
      rows: rows.map(({ project, ...s }) => ({ ...project, units: { total: s.total ?? 0, available: s.available ?? 0, hold: s.hold ?? 0, booked: s.booked ?? 0, sold: s.sold ?? 0, blocked: s.blocked ?? 0 }, minPrice: s.minPrice, maxPrice: s.maxPrice, inventoryValue: s.inventoryValue ?? 0 })),
      limit: plan.projects,
    });
  })

  .post("/projects", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const v = await parse(c, projectSchema);
    const plan = planOf(ctx.org.plan);
    if (plan.projects !== null) {
      const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(projects);
      if (n >= plan.projects) fail(402, `The ${plan.name} plan includes ${plan.projects} projects. Contact Estiq to upgrade.`, "upgrade");
    }
    const [row] = await ctx.db.insert(projects).values({ ...v, orgId: ctx.org.id }).returning();
    return c.json(row, 201);
  })

  .get("/projects/:id", perm("properties"), async (c) => {
    const ctx = c.get("ctx");
    const project = await findOr404(ctx.db, projects, idParam(c));
    const [unitRows, [{ interested }], parking] = await Promise.all([
      ctx.db.select().from(units).where(eq(units.projectId, project.id)).orderBy(asc(units.tower), asc(units.floor), asc(units.unitNo)),
      ctx.db.select({ interested: sql`count(*)`.mapWith(Number) }).from(leads).where(and(eq(leads.projectId, project.id), inArray(leads.status, ["new", "contacted", "qualified", "visit_scheduled", "visited", "negotiation"]))),
      ctx.db
        .select({ ...pick(parkingSlots, ["id", "level", "code", "type", "price", "status", "bookingId"]), bookingNo: bookings.bookingNo })
        .from(parkingSlots)
        .leftJoin(bookings, eq(bookings.id, parkingSlots.bookingId))
        .where(eq(parkingSlots.projectId, project.id))
        .orderBy(asc(parkingSlots.level), asc(parkingSlots.code)),
    ]);
    return c.json({ ...project, units: unitRows, openLeads: interested, parking });
  })

  .patch("/projects/:id", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const project = await findOr404(ctx.db, projects, idParam(c));
    const v = await parse(c, projectSchema.partial());
    const [row] = await ctx.db.update(projects).set(v).where(eq(projects.id, project.id)).returning();
    return c.json(row);
  })

  .delete("/projects/:id", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const project = await findOr404(ctx.db, projects, idParam(c));
    const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(bookings).where(eq(bookings.projectId, project.id));
    if (n) fail(409, "This project has bookings. Cancel or move them before deleting it.");
    await ctx.db.delete(projects).where(eq(projects.id, project.id));
    return c.json({ ok: true });
  })

  // Units of a project for pickers: ?status=available
  .get("/units", perm("properties"), async (c) => {
    const ctx = c.get("ctx");
    const projectId = c.req.query("project");
    const status = c.req.query("status");
    const rows = await ctx.db
      .select({ id: units.id, projectId: units.projectId, tower: units.tower, unitNo: units.unitNo, floor: units.floor, configuration: units.configuration, areaSqft: units.areaSqft, price: units.price, status: units.status, project: projects.name })
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .where(and(projectId ? eq(units.projectId, projectId) : undefined, status ? eq(units.status, status) : undefined))
      .orderBy(asc(projects.name), asc(units.tower), asc(units.floor), asc(units.unitNo))
      .limit(2000);
    return c.json(rows);
  })

  .post("/projects/:id/units", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const project = await findOr404(ctx.db, projects, idParam(c));
    const v = await parse(c, z.object(unitFields));
    try {
      const [row] = await ctx.db.insert(units).values({ ...v, floor: v.floor ?? 0, price: v.price ?? 0, orgId: ctx.org.id, projectId: project.id }).returning();
      return c.json(row, 201);
    } catch (e) {
      if (String(e?.cause?.message ?? e?.message).includes("units_project_no_idx")) fail(409, "That unit number already exists in this tower");
      throw e;
    }
  })

  // Generates a block of units: towers × floors × units per floor, numbered 101, 102 … 1204.
  .post("/projects/:id/units/bulk", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const project = await findOr404(ctx.db, projects, idParam(c));
    const v = await parse(
      c,
      z.object({
        towers: z.preprocess((x) => String(x ?? "").split(",").map((s) => s.trim()).filter((s, i, a) => a.indexOf(s) === i), z.array(z.string().max(20)).max(20)),
        fromFloor: z.coerce.number().int().min(0).max(200),
        toFloor: z.coerce.number().int().min(0).max(200),
        perFloor: z.coerce.number().int().min(1, "At least one unit per floor").max(50),
        configuration: f.text(40),
        areaSqft: f.int(0, 1_000_000),
        ratePerSqft: f.money(),
        facing: f.text(30),
      })
    );
    if (v.toFloor < v.fromFloor) fail(400, "The last floor is below the first");
    const towers = v.towers.length ? v.towers : [""];
    const count = towers.length * (v.toFloor - v.fromFloor + 1) * v.perFloor;
    if (count > 2000) fail(400, `That's ${count} units; add at most 2,000 at a time`);
    const existing = new Set((await ctx.db.select({ tower: units.tower, unitNo: units.unitNo }).from(units).where(eq(units.projectId, project.id))).map((u) => `${u.tower}|${u.unitNo}`));
    const values = [];
    for (const tower of towers) {
      for (let fl = v.fromFloor; fl <= v.toFloor; fl++) {
        for (let n = 1; n <= v.perFloor; n++) {
          const unitNo = fl === 0 ? `G${String(n).padStart(2, "0")}` : `${fl}${String(n).padStart(2, "0")}`;
          if (existing.has(`${tower}|${unitNo}`)) continue;
          values.push({
            orgId: ctx.org.id,
            projectId: project.id,
            tower,
            unitNo,
            floor: fl,
            configuration: v.configuration,
            areaSqft: v.areaSqft,
            price: v.areaSqft && v.ratePerSqft ? v.areaSqft * v.ratePerSqft : 0,
            facing: v.facing,
          });
        }
      }
    }
    if (values.length) await ctx.db.insert(units).values(values);
    return c.json({ created: values.length, skipped: count - values.length }, 201);
  })

  .patch("/units/:id", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const unit = await findOr404(ctx.db, units, idParam(c));
    const v = await parse(c, z.object(Object.fromEntries(Object.entries(unitFields).map(([k, s]) => [k, s.optional()]))));
    if (v.status && ["available", "hold", "blocked"].includes(v.status) && ["booked", "sold"].includes(unit.status)) {
      const [active] = await ctx.db.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.unitId, unit.id), inArray(bookings.status, ["booked", "agreement", "registered"])));
      if (active) fail(409, "This unit has an active booking. Cancel the booking to release it.");
    }
    try {
      const [row] = await ctx.db.update(units).set(v).where(eq(units.id, unit.id)).returning();
      return c.json(row);
    } catch (e) {
      if (String(e?.cause?.message ?? e?.message).includes("units_project_no_idx")) fail(409, "That unit number already exists in this tower");
      throw e;
    }
  })

  // ---------- Parking ----------

  // Slots for pickers: ?project=…&status=available
  .get("/parking", perm("properties"), async (c) => {
    const ctx = c.get("ctx");
    const projectId = c.req.query("project");
    const status = c.req.query("status");
    const rows = await ctx.db
      .select(pick(parkingSlots, ["id", "projectId", "level", "code", "type", "price", "status", "bookingId"]))
      .from(parkingSlots)
      .where(and(projectId ? eq(parkingSlots.projectId, projectId) : undefined, status ? eq(parkingSlots.status, status) : undefined))
      .orderBy(asc(parkingSlots.level), asc(parkingSlots.code))
      .limit(2000);
    return c.json(rows);
  })

  // Adds `count` slots on one level, numbered after the ones already there (B1-01, B1-02 …).
  .post("/projects/:id/parking/bulk", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const project = await findOr404(ctx.db, projects, idParam(c));
    const v = await parse(
      c,
      z.object({
        level: z.coerce.number().int().min(-5, "At most 5 basements").max(10),
        count: z.coerce.number().int().min(1, "Add at least one slot").max(500, "Add at most 500 at a time"),
        ...parkingFields,
      })
    );
    const codes = await nextSlotNumbers(ctx.db, project.id, v.level, v.count);
    await ctx.db.insert(parkingSlots).values(codes.map((code) => ({ orgId: ctx.org.id, projectId: project.id, level: v.level, code, type: v.type, price: v.price ?? 0 })));
    // A basement that has slots should also be drawn in 3D.
    const layout = project.layout ?? {};
    if (v.level < 0 && (layout.basements ?? 0) < -v.level) {
      await ctx.db.update(projects).set({ layout: { ...layout, basements: -v.level } }).where(eq(projects.id, project.id));
    }
    return c.json({ created: codes.length, from: codes[0], to: codes[codes.length - 1] }, 201);
  })

  .patch("/parking/:id", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const slot = await findOr404(ctx.db, parkingSlots, idParam(c));
    const v = await parse(
      c,
      z.object({
        type: parkingFields.type.optional(),
        price: parkingFields.price.optional(),
        status: f.oneOf(["available", "blocked"], "Allot slots from a booking").optional(),
      })
    );
    if (v.status && slot.status === "allotted") fail(409, "This slot is allotted to a booking. Release it from the booking first.");
    const [row] = await ctx.db.update(parkingSlots).set(v).where(eq(parkingSlots.id, slot.id)).returning();
    return c.json(row);
  })

  .delete("/parking/:id", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const slot = await findOr404(ctx.db, parkingSlots, idParam(c));
    if (slot.status === "allotted") fail(409, "This slot is allotted to a booking and can't be deleted");
    await ctx.db.delete(parkingSlots).where(eq(parkingSlots.id, slot.id));
    return c.json({ ok: true });
  })

  .delete("/units/:id", perm("properties", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const unit = await findOr404(ctx.db, units, idParam(c));
    const [{ n }] = await ctx.db.select({ n: sql`count(*)`.mapWith(Number) }).from(bookings).where(eq(bookings.unitId, unit.id));
    if (n) fail(409, "This unit has bookings and can't be deleted");
    await ctx.db.delete(units).where(eq(units.id, unit.id));
    return c.json({ ok: true });
  });
