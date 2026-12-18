import { NextResponse } from "next/server";
import { OPS_COOKIE } from "@/lib/session";

// Clears an Ops cookie that no longer maps to an active account (see app/session-ended/route.js).
export function GET(request) {
  const res = NextResponse.redirect(new URL("/ops/login?ended=1", request.url));
  res.cookies.set(OPS_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
