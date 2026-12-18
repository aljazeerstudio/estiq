import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentUser, publicContext } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/session";
import { Shell } from "./shell";
import { Held } from "./held";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }) {
  const ctx = await getCurrentUser();
  if (!ctx) {
    // A cookie that no longer works must be cleared, or sign-in would bounce straight back here.
    const store = await cookies();
    redirect(store.has(SESSION_COOKIE) ? "/session-ended" : "/login");
  }
  if (ctx.user.mustChangePassword) redirect("/change-password");

  const session = publicContext(ctx);
  // Trial over or subscription cancelled: the data is kept, the workspace waits for Estiq Ops.
  if (session.subscription.blocked) return <Held session={session} />;
  return <Shell session={session}>{children}</Shell>;
}
