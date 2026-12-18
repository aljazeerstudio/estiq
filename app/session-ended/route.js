import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

// A session cookie that is still validly signed but no longer good (user removed or deactivated,
// password changed elsewhere, workspace suspended, database reset) is cleared here. Without this,
// sign-in would see the cookie and send the browser back to the dashboard, which sends it back to
// sign-in: a redirect loop.
export function GET(request) {
  const res = NextResponse.redirect(new URL("/login?ended=1", request.url));
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
