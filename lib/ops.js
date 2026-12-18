import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getAdminDb, schema } from "@/lib/db";
import { OPS_COOKIE, verifyOpsSession } from "@/lib/session";

// The signed-in Estiq Ops account, or null. A deactivated account, or one whose token version moved
// on (password or role changed), counts as signed out.
export async function opsAdminFromToken(token) {
  const session = await verifyOpsSession(token);
  if (!session) return null;
  const db = await getAdminDb();
  const [admin] = await db.select().from(schema.opsAdmins).where(eq(schema.opsAdmins.id, session.adminId)).limit(1);
  if (!admin || !admin.isActive || admin.tokenVersion !== session.tokenVersion) return null;
  const { passwordHash, failedLogins, lockedUntil, ...safe } = admin;
  return safe;
}

export const getOpsAdmin = cache(async () => {
  const store = await cookies();
  return opsAdminFromToken(store.get(OPS_COOKIE)?.value);
});
