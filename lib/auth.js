import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { tenantDb, schema } from "@/lib/db";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { permissionsFor } from "@/lib/permissions";
import { subscriptionState } from "@/lib/plans";

/**
 * Everything about a signed-in workspace user, from a session cookie's value, or null when the
 * session is no longer good (user gone or deactivated, password changed since, workspace suspended).
 * Used by the Hono API middleware and by the dashboard layout.
 */
export async function contextFromToken(token) {
  const session = await verifySession(token);
  if (!session) return null;

  // Looked up inside the session's own workspace, so row-level security refuses a user id that
  // belongs to any other workspace.
  const db = await tenantDb(session.orgId);
  const [row] = await db
    .select({ user: schema.users, org: schema.organizations, role: schema.roles })
    .from(schema.users)
    .innerJoin(schema.organizations, eq(schema.users.orgId, schema.organizations.id))
    .leftJoin(schema.roles, eq(schema.users.roleId, schema.roles.id))
    .where(eq(schema.users.id, session.userId))
    .limit(1);

  if (!row || row.user.orgId !== session.orgId) return null;
  if (!row.user.isActive) return null;
  if (row.org.status !== "active") return null; // suspended by Estiq Ops: locked out at once
  if (row.user.tokenVersion !== session.tokenVersion) return null;

  const { passwordHash, failedLogins, lockedUntil, ...user } = row.user;
  const { permissions, scope } = permissionsFor(user, row.role);
  return {
    user,
    org: row.org,
    role: row.role ? { id: row.role.id, name: row.role.name } : null,
    permissions,
    scope,
    subscription: subscriptionState(row.org),
    db,
  };
}

// For server components (the dashboard layout). Cached per request.
export const getCurrentUser = cache(async () => {
  const store = await cookies();
  return contextFromToken(store.get(SESSION_COOKIE)?.value);
});

// What the browser may know about the signed-in user (no database handle, no secrets).
export function publicContext(ctx) {
  const { user, org, role, permissions, scope, subscription } = ctx;
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      designation: user.designation,
      isOwner: user.isOwner,
      mustChangePassword: user.mustChangePassword,
    },
    org: {
      id: org.id,
      name: org.name,
      city: org.city,
      currency: org.currency,
      plan: org.plan,
      subscriptionStatus: org.subscriptionStatus,
      renewsOn: org.renewsOn,
    },
    role,
    permissions,
    scope,
    subscription: {
      plan: subscription.plan,
      status: subscription.status,
      daysLeft: subscription.daysLeft,
      blocked: subscription.blocked,
      reason: subscription.reason ?? null,
      banner: subscription.banner ?? null,
    },
  };
}
