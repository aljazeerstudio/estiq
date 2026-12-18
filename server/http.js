import "server-only";
import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { getCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { contextFromToken } from "@/lib/auth";
import { opsAdminFromToken } from "@/lib/ops";
import { OPS_COOKIE, SESSION_COOKIE } from "@/lib/session";
import { can } from "@/lib/permissions";
import { hasFeature, planFor, FEATURE_LABELS } from "@/lib/plans";
import { schema } from "@/lib/db";

// ---------- Errors ----------

/** Stops the request with a JSON error: { error, code? }. */
export function fail(status, message, code) {
  throw new HTTPException(status, { message, cause: code ? { code } : undefined });
}

// ---------- Validation ----------

/** Reads the JSON body and validates it; the first problem becomes a 400 with a readable message. */
export async function parse(c, shape) {
  let body;
  try {
    body = await c.req.json();
  } catch {
    fail(400, "Expected a JSON body");
  }
  const result = shape.safeParse(body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path?.length ? `${issue.path.join(".")}: ` : "";
    fail(400, issue.message.startsWith("Invalid") ? `${field}${issue.message}` : issue.message);
  }
  return result.data;
}

const blank = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

// Field helpers for forms, where an empty input means "none".
export const f = {
  text: (max = 200) => z.preprocess((v) => (blank(v) ? null : String(v).trim()), z.string().max(max).nullable()),
  required: (message, max = 200) => z.string({ error: message }).trim().min(1, message).max(max),
  email: () => z.preprocess((v) => (blank(v) ? null : String(v).trim().toLowerCase()), z.email("Enter a valid email").nullable()),
  phone: () =>
    z.preprocess(
      (v) => (blank(v) ? null : String(v).trim()),
      z.string().regex(/^[+\d][\d\s-]{6,19}$/, "Enter a valid phone number").nullable()
    ),
  money: () =>
    z.preprocess(
      (v) => (blank(v) ? null : Number(String(v).replace(/[,\s₹]/g, ""))),
      z.number({ error: "Enter an amount" }).int("Use whole numbers").min(0, "Amounts can't be negative").max(1e13).nullable()
    ),
  int: (min = 0, max = 1e6) => z.preprocess((v) => (blank(v) ? null : Number(v)), z.number().int().min(min).max(max).nullable()),
  ref: () => z.preprocess((v) => (blank(v) ? null : v), z.uuid("Pick a valid record").nullable()),
  date: () => z.preprocess((v) => (blank(v) ? null : v), z.iso.date("Enter a valid date").nullable()),
  datetime: () =>
    z.preprocess((v) => (blank(v) ? null : new Date(v)), z.date({ error: "Enter a valid date and time" }).nullable()).refine((d) => d === null || !Number.isNaN(d.getTime()), "Enter a valid date and time"),
  bool: () => z.preprocess((v) => v === true || v === "true" || v === "on" || v === 1, z.boolean()),
  oneOf: (values, message = "Pick a valid option") => z.enum(values, { error: message }),
};

export const idParam = (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) fail(404, "Not found");
  return id;
};

// ---------- Workspace requests ----------

/**
 * Signs in the workspace user from their cookie and puts { user, org, db, permissions, scope,
 * subscription } on c.var.ctx. `allowBlocked` lets the profile/sign-out routes work while the
 * subscription is held.
 */
export const workspace = ({ allowBlocked = false, allowPasswordChange = false } = {}) =>
  async function workspaceAuth(c, next) {
    const ctx = await contextFromToken(getCookie(c, SESSION_COOKIE));
    if (!ctx) fail(401, "Your session has ended. Sign in again.", "signed_out");
    if (ctx.user.mustChangePassword && !allowPasswordChange) fail(403, "Choose a new password first.", "password_change");
    if (ctx.subscription.blocked && !allowBlocked) fail(402, ctx.subscription.reason, "subscription");
    c.set("ctx", ctx);
    await next();
  };

/** Requires a module permission ("view" or "manage"). */
export const perm = (module, level = "view") =>
  async function permission(c, next) {
    const { permissions } = c.get("ctx");
    if (!can(permissions, module, level)) {
      fail(403, level === "manage" ? "You can view this but not change it." : "Your role doesn't include this section.", "forbidden");
    }
    await next();
  };

/** Requires the workspace's plan to include a feature. */
export const feature = (key) =>
  async function planGate(c, next) {
    const { org } = c.get("ctx");
    if (!hasFeature(org.plan, key)) {
      fail(402, `${FEATURE_LABELS[key]} is part of the ${planFor(key).name} plan. Contact Estiq to upgrade.`, "upgrade");
    }
    await next();
  };

/** True when the user's role only sees records assigned to them. */
export const ownOnly = (c) => c.get("ctx").scope === "own";

/**
 * Checks that referenced records exist in this workspace. Foreign keys are checked by Postgres
 * without row-level security, so without this a request could link to another company's row.
 */
export async function assertOwned(db, refs) {
  for (const [table, ids] of refs) {
    const list = [ids].flat().filter(Boolean);
    if (!list.length) continue;
    const rows = await db.select({ id: table.id }).from(table).where(inArray(table.id, list));
    if (rows.length !== new Set(list).size) fail(400, "A linked record doesn't exist in this workspace.");
  }
}

/** Selects only some columns of a table: pick(leads, ["id", "name"]). */
export const pick = (table, keys) => Object.fromEntries(keys.map((k) => [k, table[k]]));

export async function logActivity(db, ctx, values) {
  await db.insert(schema.activities).values({ orgId: ctx.org.id, userId: ctx.user.id, ...values });
}

export async function findOr404(db, table, id, extra) {
  const [row] = await db.select().from(table).where(extra ? extra(eq(table.id, id)) : eq(table.id, id)).limit(1);
  if (!row) fail(404, "Not found");
  return row;
}

// ---------- Ops requests ----------

export const ops = ({ role, allowPasswordChange = false } = {}) =>
  async function opsAuth(c, next) {
    const admin = await opsAdminFromToken(getCookie(c, OPS_COOKIE));
    if (!admin) fail(401, "Your session has ended. Sign in again.", "signed_out");
    if (admin.mustChangePassword && !allowPasswordChange) fail(403, "Choose a new password first.", "password_change");
    if (role === "admin" && admin.role !== "admin") fail(403, "Only Ops admins can do that.", "forbidden");
    c.set("admin", admin);
    await next();
  };
