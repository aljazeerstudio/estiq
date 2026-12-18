import { NextResponse } from "next/server";
import { OPS_COOKIE, SESSION_COOKIE, verifyOpsSession, verifySession } from "@/lib/session";

// Optimistic routing only; real authorization happens in the Hono API (every request) and in the
// dashboard / ops layouts.

const APP_PREFIXES = [
  "/dashboard",
  "/leads",
  "/customers",
  "/follow-ups",
  "/site-visits",
  "/properties",
  "/bookings",
  "/whatsapp",
  "/reports",
  "/employees",
  "/departments",
  "/settings",
  "/change-password",
];

const isOpsPath = (p) => p === "/ops" || p.startsWith("/ops/") || p.startsWith("/api/ops/") || p === "/api/ops";

/**
 * Which address serves what, once APP_HOST and OPS_HOST are set (production):
 *   APP_HOST  app.estiq.in  workspace users: sign-in and the dashboard. Ops doesn't exist here (404).
 *   OPS_HOST  ops.estiq.in  Estiq Ops only; everything else forwards to the app address.
 * Any other address (localhost, preview deployments) serves everything.
 */
function routeByHost(request) {
  const appHost = process.env.APP_HOST?.toLowerCase();
  const opsHost = process.env.OPS_HOST?.toLowerCase();
  if (!appHost || !opsHost) return null;

  const { pathname, search } = request.nextUrl;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  if (host === opsHost) {
    if (pathname === "/") return NextResponse.redirect(`https://${opsHost}/ops${search}`, 307);
    if (isOpsPath(pathname)) return null;
    return NextResponse.redirect(`https://${appHost}${pathname}${search}`, 308);
  }
  if (host === appHost && isOpsPath(pathname)) {
    // As far as anyone on the customer address can tell, Ops doesn't exist.
    return pathname.startsWith("/api/") ? NextResponse.json({ error: "Not found" }, { status: 404 }) : new NextResponse("Not found", { status: 404 });
  }
  return null;
}

export async function proxy(request) {
  const byHost = routeByHost(request);
  if (byHost) return byHost;

  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.next();

  if (isOpsPath(pathname)) {
    const staff = await verifyOpsSession(request.cookies.get(OPS_COOKIE)?.value);
    if (pathname === "/ops/login") return staff ? NextResponse.redirect(new URL("/ops", request.url)) : NextResponse.next();
    return staff ? NextResponse.next() : NextResponse.redirect(new URL("/ops/login", request.url));
  }

  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  const isApp = APP_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (isApp && !session) {
    const to = new URL("/login", request.url);
    if (pathname !== "/dashboard") to.searchParams.set("next", pathname);
    return NextResponse.redirect(to);
  }
  if (pathname === "/login" && session) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
