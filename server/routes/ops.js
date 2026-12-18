import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { and, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import { setCookie, deleteCookie } from "hono/cookie";
import { getAdminDb, schema } from "@/lib/db";
import { OPS_COOKIE, opsCookieOptions, signOpsSession } from "@/lib/session";
import { DUMMY_HASH, LOCK_MINUTES, MAX_FAILED_LOGINS, checkPassword, hashPassword, lockMessage, passwordProblem, temporaryPassword } from "@/lib/passwords";
import { PLANS, PLAN_KEYS, SUBSCRIPTION_STATUSES, accountStanding, addDays, addMonths, planOf, trialEndsOn } from "@/lib/plans";
import { createWorkspaceDefaults, seedDemoData } from "@/lib/seed";
import { f, fail, idParam, ops, parse } from "@/server/http";

const { opsAdmins, organizations, users, opsFollowUps, leads, projects, bookings } = schema;

const CURRENCIES = ["INR", "USD", "AED", "GBP", "EUR"];

async function issueCookie(c, admin) {
  const token = await signOpsSession({ adminId: admin.id, tokenVersion: admin.tokenVersion });
  setCookie(c, OPS_COOKIE, token, opsCookieOptions);
}

function appSignInUrl(c) {
  if (process.env.APP_HOST) return `https://${process.env.APP_HOST}/login`;
  const url = new URL(c.req.url);
  const host = c.req.header("x-forwarded-host") ?? url.host;
  const proto = c.req.header("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}/login`;
}

// Workspaces with their owner, usage, standing and the latest Ops follow-up.
async function listWorkspaces(db, { q, id } = {}) {
  const usersCount = db
    .select({ orgId: users.orgId, n: sql`count(*)`.mapWith(Number).as("users_n") })
    .from(users)
    .where(eq(users.isActive, true))
    .groupBy(users.orgId)
    .as("uc");
  const leadsCount = db.select({ orgId: leads.orgId, n: sql`count(*)`.mapWith(Number).as("leads_n") }).from(leads).groupBy(leads.orgId).as("lc");
  const projectsCount = db
    .select({ orgId: projects.orgId, n: sql`count(*)`.mapWith(Number).as("projects_n") })
    .from(projects)
    .groupBy(projects.orgId)
    .as("pc");
  const bookingsCount = db
    .select({ orgId: bookings.orgId, n: sql`count(*)`.mapWith(Number).as("bookings_n") })
    .from(bookings)
    .groupBy(bookings.orgId)
    .as("bc");
  const owner = db
    .select({ orgId: users.orgId, id: users.id, name: users.name, email: users.email, phone: users.phone, lastLoginAt: users.lastLoginAt })
    .from(users)
    .where(eq(users.isOwner, true))
    .as("ow");
  const lastFollow = db
    .selectDistinctOn([opsFollowUps.orgId], {
      orgId: opsFollowUps.orgId,
      note: opsFollowUps.note,
      nextAt: opsFollowUps.nextAt,
      createdAt: opsFollowUps.createdAt,
    })
    .from(opsFollowUps)
    .orderBy(opsFollowUps.orgId, desc(opsFollowUps.createdAt))
    .as("lf");

  const where = [];
  if (id) where.push(eq(organizations.id, id));
  if (q) where.push(or(ilike(organizations.name, `%${q}%`), ilike(owner.email, `%${q}%`), ilike(owner.name, `%${q}%`)));

  const rows = await db
    .select({
      org: organizations,
      owner: { id: owner.id, name: owner.name, email: owner.email, phone: owner.phone, lastLoginAt: owner.lastLoginAt },
      users: usersCount.n,
      leads: leadsCount.n,
      projects: projectsCount.n,
      bookings: bookingsCount.n,
      lastFollowUp: { note: lastFollow.note, nextAt: lastFollow.nextAt, createdAt: lastFollow.createdAt },
    })
    .from(organizations)
    .leftJoin(owner, eq(owner.orgId, organizations.id))
    .leftJoin(usersCount, eq(usersCount.orgId, organizations.id))
    .leftJoin(leadsCount, eq(leadsCount.orgId, organizations.id))
    .leftJoin(projectsCount, eq(projectsCount.orgId, organizations.id))
    .leftJoin(bookingsCount, eq(bookingsCount.orgId, organizations.id))
    .leftJoin(lastFollow, eq(lastFollow.orgId, organizations.id))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(organizations.createdAt));

  return rows.map((r) => {
    const standing = accountStanding(r.org);
    const plan = planOf(r.org.plan);
    return {
      ...r.org,
      owner: r.owner?.id ? r.owner : null,
      usage: { users: r.users ?? 0, leads: r.leads ?? 0, projects: r.projects ?? 0, bookings: r.bookings ?? 0 },
      limits: { users: plan.users, projects: plan.projects },
      planName: plan.name,
      price: plan.price,
      standing: { key: standing.key, label: standing.label, tone: standing.tone, followUp: standing.followUp, daysLeft: standing.daysLeft },
      lastFollowUp: r.lastFollowUp?.createdAt ? r.lastFollowUp : null,
    };
  });
}

const isPaying = (w) => w.status === "active" && ["active", "past_due"].includes(w.subscriptionStatus);

// Who needs a call: anything the standing flags, plus anyone whose scheduled follow-up date has come.
function needsFollowUp(w, now = Date.now()) {
  if (w.standing.followUp) return true;
  return Boolean(w.lastFollowUp?.nextAt && new Date(w.lastFollowUp.nextAt).getTime() <= now);
}

const URGENCY = { trial_ended: 0, past_due: 1, trial_ending: 2, suspended: 3, cancelled: 4, trial: 5, active: 6 };

const workspaceSchema = z.object({
  company: f.required("Enter the company name", 120),
  city: f.text(80),
  phone: f.phone(),
  email: f.email(),
  reraNumber: f.text(80),
  currency: f.oneOf(CURRENCIES).default("INR"),
  plan: f.oneOf(PLAN_KEYS, "Pick a plan"),
  billing: f.oneOf(["trial", "active"], "Choose free trial or paid"),
  months: z.coerce.number().int().min(1).max(36).default(1),
  ownerName: f.required("Enter the admin's name", 120),
  ownerEmail: z.email("Enter the admin's email").transform((e) => e.trim().toLowerCase()),
  ownerPhone: f.phone(),
  password: f.text(128),
  demo: f.bool().default(false),
});

const memberSchema = z.object({
  name: f.required("Enter their name", 120),
  email: z.email("Enter a valid email").transform((e) => e.trim().toLowerCase()),
  role: f.oneOf(["admin", "staff"]),
});

// The console must always keep at least one active admin.
async function wouldLeaveNoAdmin(db, id) {
  const [{ n }] = await db
    .select({ n: sql`count(*)`.mapWith(Number) })
    .from(opsAdmins)
    .where(and(eq(opsAdmins.role, "admin"), eq(opsAdmins.isActive, true), ne(opsAdmins.id, id)));
  return n === 0;
}

const safeAdmin = ({ passwordHash, failedLogins, lockedUntil, ...a }) => a;

export const opsRoutes = new Hono()
  // ---------- Sign in ----------
  .post("/login", async (c) => {
    const { email, password } = await parse(
      c,
      z.object({ email: z.string().trim().toLowerCase().min(1, "Enter your email"), password: z.string().min(1, "Enter your password") })
    );
    const db = await getAdminDb();
    const [admin] = await db.select().from(opsAdmins).where(eq(opsAdmins.email, email)).limit(1);
    if (!admin) {
      await checkPassword(password, DUMMY_HASH);
      fail(401, "Wrong email or password");
    }
    if (admin.lockedUntil && admin.lockedUntil > new Date()) fail(429, lockMessage(admin.lockedUntil));
    if (!(await checkPassword(password, admin.passwordHash)) || !admin.isActive) {
      const failed = admin.failedLogins + 1;
      const lock = failed >= MAX_FAILED_LOGINS;
      await db
        .update(opsAdmins)
        .set({ failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null })
        .where(eq(opsAdmins.id, admin.id));
      fail(401, "Wrong email or password");
    }
    await db.update(opsAdmins).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(opsAdmins.id, admin.id));
    await issueCookie(c, admin);
    return c.json({ ok: true, mustChangePassword: admin.mustChangePassword });
  })

  .post("/logout", (c) => {
    deleteCookie(c, OPS_COOKIE, { path: "/" });
    return c.json({ ok: true });
  })

  .get("/me", ops({ allowPasswordChange: true }), (c) => c.json(c.get("admin")))

  .post("/password", ops({ allowPasswordChange: true }), async (c) => {
    const me = c.get("admin");
    const { current, next } = await parse(c, z.object({ current: z.string().min(1, "Enter your current password"), next: z.string() }));
    const problem = passwordProblem(next);
    if (problem) fail(400, problem);
    if (next === current) fail(400, "Choose a password different from the current one");
    const db = await getAdminDb();
    const [row] = await db.select({ hash: opsAdmins.passwordHash }).from(opsAdmins).where(eq(opsAdmins.id, me.id));
    if (!(await checkPassword(current, row.hash))) fail(400, "Current password is wrong");
    const [updated] = await db
      .update(opsAdmins)
      .set({ passwordHash: await hashPassword(next), mustChangePassword: false, tokenVersion: sql`${opsAdmins.tokenVersion} + 1` })
      .where(eq(opsAdmins.id, me.id))
      .returning();
    await issueCookie(c, updated);
    return c.json({ ok: true });
  })

  // ---------- Overview ----------
  .get("/overview", ops(), async (c) => {
    const db = await getAdminDb();
    const all = await listWorkspaces(db);
    const paying = all.filter(isPaying);
    const byPlan = PLAN_KEYS.map((k) => ({
      key: k,
      name: PLANS[k].name,
      price: PLANS[k].price,
      paying: paying.filter((w) => w.plan === k).length,
      trial: all.filter((w) => w.subscriptionStatus === "trial" && w.plan === k && w.standing.key !== "trial_ended").length,
    }));
    const queue = all
      .filter((w) => needsFollowUp(w))
      .sort((a, b) => (URGENCY[a.standing.key] ?? 9) - (URGENCY[b.standing.key] ?? 9));
    const count = (key) => all.filter((w) => w.standing.key === key).length;
    return c.json({
      totals: {
        workspaces: all.length,
        mrr: paying.reduce((s, w) => s + w.price, 0),
        paying: paying.length,
        trials: count("trial") + count("trial_ending"),
        trialEnded: count("trial_ended"),
        pastDue: count("past_due"),
        suspended: count("suspended"),
        users: all.reduce((s, w) => s + w.usage.users, 0),
      },
      byPlan,
      queue: queue.slice(0, 8),
      queueSize: queue.length,
      recent: all.slice(0, 6),
    });
  })

  // ---------- Workspaces ----------
  .get("/workspaces", ops(), async (c) => {
    const db = await getAdminDb();
    const q = c.req.query("q")?.trim() || undefined;
    const standing = c.req.query("standing");
    let rows = await listWorkspaces(db, { q });
    if (standing === "followup") rows = rows.filter((w) => needsFollowUp(w));
    else if (standing === "trial") rows = rows.filter((w) => ["trial", "trial_ending"].includes(w.standing.key));
    else if (standing) rows = rows.filter((w) => w.standing.key === standing);
    return c.json(rows);
  })

  .post("/workspaces", ops(), async (c) => {
    const me = c.get("admin");
    const v = await parse(c, workspaceSchema);
    if (v.password) {
      const problem = passwordProblem(v.password);
      if (problem) fail(400, `Temporary password: ${problem.toLowerCase()}`);
    }
    const password = v.password || temporaryPassword();
    const db = await getAdminDb();
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, v.ownerEmail)).limit(1);
    if (taken) fail(409, "That email already has an Estiq account");

    const passwordHash = await hashPassword(password);
    const org = await db.transaction(async (tx) => {
      const [o] = await tx
        .insert(organizations)
        .values({
          name: v.company,
          city: v.city,
          phone: v.phone,
          email: v.email,
          reraNumber: v.reraNumber,
          currency: v.currency,
          plan: v.plan,
          subscriptionStatus: v.billing === "trial" ? "trial" : "active",
          renewsOn: v.billing === "trial" ? trialEndsOn() : addMonths(v.months),
          createdBy: me.id,
        })
        .returning();
      const defaults = await createWorkspaceDefaults(tx, o.id);
      const [owner] = await tx
        .insert(users)
        .values({
          orgId: o.id,
          name: v.ownerName,
          email: v.ownerEmail,
          phone: v.ownerPhone,
          designation: "Managing Director",
          passwordHash,
          isOwner: true,
          roleId: defaults.roles["Administrator"],
          departmentId: defaults.departments["Management"],
          mustChangePassword: true,
        })
        .returning();
      await tx.insert(opsFollowUps).values({
        orgId: o.id,
        adminId: me.id,
        channel: "note",
        note: v.billing === "trial" ? `Workspace created on a 7-day free trial of ${PLANS[v.plan].name}.` : `Workspace created on ${PLANS[v.plan].name} (paid, ${v.months} month${v.months === 1 ? "" : "s"}).`,
        nextAt: v.billing === "trial" ? new Date(`${trialEndsOn()}T10:00:00`) : null,
      });
      if (v.demo) await seedDemoData(tx, o.id, owner.id, defaults);
      return o;
    });

    return c.json(
      { ok: true, id: org.id, credentials: { workspace: org.name, name: v.ownerName, email: v.ownerEmail, password, signInUrl: appSignInUrl(c) } },
      201
    );
  })

  .get("/workspaces/:id", ops(), async (c) => {
    const id = idParam(c);
    const db = await getAdminDb();
    const [w] = await listWorkspaces(db, { id });
    if (!w) fail(404, "Workspace not found");
    const team = await db
      .select({ id: users.id, name: users.name, email: users.email, designation: users.designation, isOwner: users.isOwner, isActive: users.isActive, lastLoginAt: users.lastLoginAt })
      .from(users)
      .where(eq(users.orgId, id))
      .orderBy(desc(users.isOwner), users.name);
    const history = await db
      .select({ id: opsFollowUps.id, channel: opsFollowUps.channel, note: opsFollowUps.note, nextAt: opsFollowUps.nextAt, createdAt: opsFollowUps.createdAt, by: opsAdmins.name })
      .from(opsFollowUps)
      .leftJoin(opsAdmins, eq(opsAdmins.id, opsFollowUps.adminId))
      .where(eq(opsFollowUps.orgId, id))
      .orderBy(desc(opsFollowUps.createdAt));
    return c.json({ ...w, team, history });
  })

  .patch("/workspaces/:id", ops(), async (c) => {
    const id = idParam(c);
    const me = c.get("admin");
    const v = await parse(
      c,
      z.object({
        name: f.required("Enter the company name", 120).optional(),
        city: f.text(80).optional(),
        phone: f.phone().optional(),
        email: f.email().optional(),
        reraNumber: f.text(80).optional(),
        currency: f.oneOf(CURRENCIES).optional(),
        plan: f.oneOf(PLAN_KEYS).optional(),
        subscriptionStatus: f.oneOf(SUBSCRIPTION_STATUSES).optional(),
        renewsOn: f.date().optional(),
        status: f.oneOf(["active", "suspended"]).optional(),
      })
    );
    if (v.status && me.role !== "admin") fail(403, "Only Ops admins can suspend or reactivate a workspace.");
    if (!Object.keys(v).length) fail(400, "Nothing to change");
    const db = await getAdminDb();
    const [before] = await db.select().from(organizations).where(eq(organizations.id, id));
    if (!before) fail(404, "Workspace not found");
    await db.update(organizations).set(v).where(eq(organizations.id, id));

    const changes = [];
    if (v.plan && v.plan !== before.plan) changes.push(`plan ${planOf(before.plan).name} → ${planOf(v.plan).name}`);
    if (v.subscriptionStatus && v.subscriptionStatus !== before.subscriptionStatus) changes.push(`subscription ${before.subscriptionStatus} → ${v.subscriptionStatus}`);
    if (v.renewsOn !== undefined && v.renewsOn !== before.renewsOn) changes.push(`renewal date → ${v.renewsOn ?? "none"}`);
    if (v.status && v.status !== before.status) changes.push(v.status === "suspended" ? "workspace suspended" : "workspace reactivated");
    if (changes.length) await db.insert(opsFollowUps).values({ orgId: id, adminId: me.id, channel: "note", note: `Changed: ${changes.join(", ")}.` });
    return c.json({ ok: true });
  })

  // Converts a trial (or renews/upgrades a subscription): paid, unlocked, renewing in N months.
  .post("/workspaces/:id/activate", ops(), async (c) => {
    const id = idParam(c);
    const me = c.get("admin");
    const { plan, months } = await parse(c, z.object({ plan: f.oneOf(PLAN_KEYS, "Pick a plan"), months: z.coerce.number().int().min(1).max(36) }));
    const db = await getAdminDb();
    const [before] = await db.select().from(organizations).where(eq(organizations.id, id));
    if (!before) fail(404, "Workspace not found");
    // Renewing early extends from the current renewal date; otherwise from today.
    const from = before.subscriptionStatus === "active" && before.renewsOn && new Date(before.renewsOn) > new Date() ? new Date(`${before.renewsOn}T00:00:00`) : new Date();
    const renewsOn = addMonths(months, from);
    await db.update(organizations).set({ plan, subscriptionStatus: "active", renewsOn, status: "active" }).where(eq(organizations.id, id));
    await db.insert(opsFollowUps).values({
      orgId: id,
      adminId: me.id,
      channel: "note",
      note: `Activated ${PLANS[plan].name} for ${months} month${months === 1 ? "" : "s"} (₹${(PLANS[plan].price * months).toLocaleString("en-IN")}). Renews on ${renewsOn}.`,
    });
    return c.json({ ok: true, renewsOn });
  })

  .post("/workspaces/:id/extend-trial", ops(), async (c) => {
    const id = idParam(c);
    const me = c.get("admin");
    const { days } = await parse(c, z.object({ days: z.coerce.number().int().min(1, "At least one day").max(30, "At most 30 days") }));
    const db = await getAdminDb();
    const [before] = await db.select().from(organizations).where(eq(organizations.id, id));
    if (!before) fail(404, "Workspace not found");
    const base = before.renewsOn && new Date(`${before.renewsOn}T23:59:59`) > new Date() ? new Date(`${before.renewsOn}T00:00:00`) : addDaysDate(-1);
    const renewsOn = addDays(days, base);
    await db.update(organizations).set({ subscriptionStatus: "trial", renewsOn }).where(eq(organizations.id, id));
    await db.insert(opsFollowUps).values({ orgId: id, adminId: me.id, channel: "note", note: `Trial extended by ${days} day${days === 1 ? "" : "s"}; now ends on ${renewsOn}.` });
    return c.json({ ok: true, renewsOn });
  })

  .post("/workspaces/:id/followups", ops(), async (c) => {
    const id = idParam(c);
    const me = c.get("admin");
    const v = await parse(
      c,
      z.object({
        channel: f.oneOf(["call", "whatsapp", "email", "meeting", "note"]),
        note: f.required("Write what happened", 2000),
        nextAt: f.datetime().optional(),
      })
    );
    const db = await getAdminDb();
    const [exists] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, id));
    if (!exists) fail(404, "Workspace not found");
    await db.insert(opsFollowUps).values({ orgId: id, adminId: me.id, channel: v.channel, note: v.note, nextAt: v.nextAt ?? null });
    return c.json({ ok: true }, 201);
  })

  // Gives a workspace owner a new temporary password. They must replace it at sign-in.
  .post("/workspaces/:id/reset-owner", ops({ role: "admin" }), async (c) => {
    const id = idParam(c);
    const db = await getAdminDb();
    const password = temporaryPassword();
    const [owner] = await db
      .update(users)
      .set({ passwordHash: await hashPassword(password), mustChangePassword: true, tokenVersion: sql`${users.tokenVersion} + 1`, failedLogins: 0, lockedUntil: null, isActive: true })
      .where(and(eq(users.orgId, id), eq(users.isOwner, true)))
      .returning({ name: users.name, email: users.email });
    if (!owner) fail(404, "Owner not found");
    const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, id));
    await db.insert(opsFollowUps).values({ orgId: id, adminId: c.get("admin").id, channel: "note", note: `Owner password reset for ${owner.email}.` });
    return c.json({ ok: true, credentials: { workspace: org.name, ...owner, password, signInUrl: appSignInUrl(c) } });
  })

  // ---------- Ops team ----------
  .get("/team", ops(), async (c) => {
    const db = await getAdminDb();
    const rows = await db.select().from(opsAdmins).orderBy(desc(opsAdmins.role), opsAdmins.name);
    return c.json(rows.map(safeAdmin));
  })

  .post("/team", ops({ role: "admin" }), async (c) => {
    const me = c.get("admin");
    const v = await parse(c, memberSchema);
    const db = await getAdminDb();
    const [taken] = await db.select({ id: opsAdmins.id }).from(opsAdmins).where(eq(opsAdmins.email, v.email));
    if (taken) fail(409, "That email already has an Ops account");
    const password = temporaryPassword();
    await db.insert(opsAdmins).values({ ...v, passwordHash: await hashPassword(password), mustChangePassword: true, createdBy: me.id });
    return c.json({ ok: true, credentials: { name: v.name, email: v.email, password } }, 201);
  })

  .patch("/team/:id", ops({ role: "admin" }), async (c) => {
    const id = idParam(c);
    const me = c.get("admin");
    const v = await parse(c, z.object({ role: f.oneOf(["admin", "staff"]).optional(), isActive: z.boolean().optional() }));
    if (id === me.id) fail(400, "Ask another admin to change your own account");
    const db = await getAdminDb();
    if ((v.role === "staff" || v.isActive === false) && (await wouldLeaveNoAdmin(db, id))) fail(400, "Ops needs at least one active admin");
    const [row] = await db
      .update(opsAdmins)
      .set({ ...v, tokenVersion: sql`${opsAdmins.tokenVersion} + 1`, failedLogins: 0, lockedUntil: null })
      .where(eq(opsAdmins.id, id))
      .returning({ id: opsAdmins.id });
    if (!row) fail(404, "Account not found");
    return c.json({ ok: true });
  })

  .post("/team/:id/reset", ops({ role: "admin" }), async (c) => {
    const id = idParam(c);
    if (id === c.get("admin").id) fail(400, "Change your own password from the account menu");
    const db = await getAdminDb();
    const password = temporaryPassword();
    const [member] = await db
      .update(opsAdmins)
      .set({ passwordHash: await hashPassword(password), mustChangePassword: true, tokenVersion: sql`${opsAdmins.tokenVersion} + 1`, failedLogins: 0, lockedUntil: null })
      .where(eq(opsAdmins.id, id))
      .returning({ name: opsAdmins.name, email: opsAdmins.email });
    if (!member) fail(404, "Account not found");
    return c.json({ ok: true, credentials: { ...member, password } });
  });

function addDaysDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}
