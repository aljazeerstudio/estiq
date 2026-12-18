import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, asc, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { WA_TEMPLATES } from "@/lib/realestate";
import { f, fail, findOr404, idParam, logActivity, ownOnly, parse, perm, feature } from "@/server/http";

// Demo mode: messages are stored in Estiq and never sent. A simulated customer reply is written with
// a timestamp a few seconds ahead, and only shows once that moment has passed, so the inbox behaves
// like a live conversation without a WhatsApp Business account.

const { waMessages, leads, projects, users } = schema;

const REPLIES = [
  "Thanks! Can you share the price sheet?",
  "Is a site visit possible this Sunday?",
  "What's the possession date?",
  "Do you have a home loan tie-up with any bank?",
  "Okay, I'll discuss with my family and get back.",
  "Can you send the floor plan for the 3 BHK?",
  "Is there any festive offer running?",
];

const visible = () => lte(waMessages.createdAt, new Date());

export const whatsappRoutes = new Hono()
  .use(feature("whatsapp"))
  .get("/conversations", perm("whatsapp"), async (c) => {
    const ctx = c.get("ctx");
    const last = ctx.db
      .selectDistinctOn([waMessages.leadId], { leadId: waMessages.leadId, body: waMessages.body, direction: waMessages.direction, at: waMessages.createdAt })
      .from(waMessages)
      .where(visible())
      .orderBy(waMessages.leadId, desc(waMessages.createdAt))
      .as("last");
    const unread = ctx.db
      .select({ leadId: waMessages.leadId, n: sql`count(*)`.mapWith(Number).as("unread") })
      .from(waMessages)
      .where(and(eq(waMessages.direction, "in"), isNull(waMessages.readAt), visible()))
      .groupBy(waMessages.leadId)
      .as("ur");
    const rows = await ctx.db
      .select({ leadId: leads.id, name: leads.name, phone: leads.phone, status: leads.status, project: projects.name, body: last.body, direction: last.direction, at: last.at, unread: unread.n })
      .from(last)
      .innerJoin(leads, eq(leads.id, last.leadId))
      .leftJoin(projects, eq(projects.id, leads.projectId))
      .leftJoin(unread, eq(unread.leadId, leads.id))
      .where(ownOnly(c) ? eq(leads.assignedTo, ctx.user.id) : undefined)
      .orderBy(desc(last.at));
    return c.json({ rows: rows.map((r) => ({ ...r, unread: r.unread ?? 0 })), templates: WA_TEMPLATES });
  })

  .get("/:id", perm("whatsapp"), async (c) => {
    const ctx = c.get("ctx");
    const lead = await findOr404(ctx.db, leads, idParam(c), (cond) => (ownOnly(c) ? and(cond, eq(leads.assignedTo, ctx.user.id)) : cond));
    const [messages, [project]] = await Promise.all([
      ctx.db
        .select({ id: waMessages.id, direction: waMessages.direction, body: waMessages.body, createdAt: waMessages.createdAt, user: users.name })
        .from(waMessages)
        .leftJoin(users, eq(users.id, waMessages.userId))
        .where(and(eq(waMessages.leadId, lead.id), visible()))
        .orderBy(asc(waMessages.createdAt)),
      lead.projectId ? ctx.db.select({ name: projects.name }).from(projects).where(eq(projects.id, lead.projectId)) : [null],
    ]);
    await ctx.db
      .update(waMessages)
      .set({ readAt: new Date() })
      .where(and(eq(waMessages.leadId, lead.id), eq(waMessages.direction, "in"), isNull(waMessages.readAt), visible()));
    return c.json({ lead: { id: lead.id, name: lead.name, phone: lead.phone, status: lead.status, project: project?.name ?? null }, messages });
  })

  .post("/:id", perm("whatsapp", "manage"), async (c) => {
    const ctx = c.get("ctx");
    const lead = await findOr404(ctx.db, leads, idParam(c), (cond) => (ownOnly(c) ? and(cond, eq(leads.assignedTo, ctx.user.id)) : cond));
    if (!lead.phone) fail(400, "This lead has no phone number");
    const { body } = await parse(c, z.object({ body: f.required("Type a message", 2000) }));
    const now = Date.now();
    const [msg] = await ctx.db.insert(waMessages).values({ orgId: ctx.org.id, leadId: lead.id, direction: "out", body, userId: ctx.user.id }).returning();
    await ctx.db.insert(waMessages).values({
      orgId: ctx.org.id,
      leadId: lead.id,
      direction: "in",
      body: REPLIES[Math.floor(Math.random() * REPLIES.length)],
      createdAt: new Date(now + 4000 + Math.floor(Math.random() * 3000)),
    });
    await ctx.db.update(leads).set({ lastContactedAt: new Date() }).where(eq(leads.id, lead.id));
    await logActivity(ctx.db, ctx, { leadId: lead.id, kind: "whatsapp", message: `WhatsApp sent: “${body.length > 80 ? body.slice(0, 80) + "…" : body}”` });
    return c.json(msg, 201);
  });
