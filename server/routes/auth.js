import "server-only";
import { Hono } from "hono";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { setCookie, deleteCookie } from "hono/cookie";
import { getAdminDb, schema } from "@/lib/db";
import { publicContext } from "@/lib/auth";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";
import { DUMMY_HASH, LOCK_MINUTES, MAX_FAILED_LOGINS, checkPassword, hashPassword, lockMessage, passwordProblem } from "@/lib/passwords";
import { f, fail, parse, workspace } from "@/server/http";

const { users, organizations } = schema;

async function issueCookie(c, user) {
  const token = await signSession({ userId: user.id, orgId: user.orgId, tokenVersion: user.tokenVersion });
  setCookie(c, SESSION_COOKIE, token, sessionCookieOptions);
}

export const auth = new Hono()
  .post("/login", async (c) => {
    const { email, password } = await parse(
      c,
      z.object({ email: z.string().trim().toLowerCase().min(1, "Enter your email"), password: z.string().min(1, "Enter your password") })
    );
    const wrong = () => fail(401, "Wrong email or password");

    // Sign-in has to find the user before knowing their workspace: the owner connection, by email only.
    const db = await getAdminDb();
    const [row] = await db
      .select({ user: users, orgStatus: organizations.status })
      .from(users)
      .innerJoin(organizations, eq(users.orgId, organizations.id))
      .where(eq(users.email, email))
      .limit(1);
    if (!row) {
      await checkPassword(password, DUMMY_HASH);
      wrong();
    }
    const user = row.user;
    if (user.lockedUntil && user.lockedUntil > new Date()) fail(429, lockMessage(user.lockedUntil));
    if (!(await checkPassword(password, user.passwordHash))) {
      const failed = user.failedLogins + 1;
      const lock = failed >= MAX_FAILED_LOGINS;
      await db
        .update(users)
        .set({ failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null })
        .where(eq(users.id, user.id));
      wrong();
    }
    if (!user.isActive) fail(403, "Your account has been deactivated. Ask your workspace admin.");
    if (row.orgStatus !== "active") fail(403, "This workspace is suspended. Contact Estiq support.");

    await db.update(users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await issueCookie(c, user);
    return c.json({ ok: true, mustChangePassword: user.mustChangePassword });
  })

  .post("/logout", (c) => {
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  })

  .get("/me", workspace({ allowBlocked: true, allowPasswordChange: true }), (c) => c.json(publicContext(c.get("ctx"))))

  // Own password. Bumps the token version (signing out other devices) and re-issues this device's cookie.
  .post("/password", workspace({ allowBlocked: true, allowPasswordChange: true }), async (c) => {
    const ctx = c.get("ctx");
    const { current, next } = await parse(c, z.object({ current: z.string().min(1, "Enter your current password"), next: z.string() }));
    const problem = passwordProblem(next);
    if (problem) fail(400, problem);
    if (next === current) fail(400, "Choose a password different from the current one");

    const [row] = await ctx.db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, ctx.user.id));
    if (!(await checkPassword(current, row.hash))) fail(400, "Current password is wrong");
    const [updated] = await ctx.db
      .update(users)
      .set({ passwordHash: await hashPassword(next), mustChangePassword: false, tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, ctx.user.id))
      .returning();
    await issueCookie(c, updated);
    return c.json({ ok: true });
  })

  .patch("/profile", workspace({ allowBlocked: true }), async (c) => {
    const ctx = c.get("ctx");
    const data = await parse(c, z.object({ name: f.required("Enter your name", 120), phone: f.phone(), designation: f.text(120) }));
    await ctx.db.update(users).set(data).where(eq(users.id, ctx.user.id));
    return c.json({ ok: true });
  });
