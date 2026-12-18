import { SignJWT, jwtVerify } from "jose";

// Edge-safe session helpers (used by proxy.js and the Hono API alike).
// Two kinds of session share the signing secret but never each other's cookie or claims: workspace
// users (es_session) and Estiq staff in the ops console (es_ops, typ "ops").

export const SESSION_COOKIE = "es_session";
export const OPS_COOKIE = "es_ops";
const MAX_AGE_DAYS = 30;
const OPS_MAX_AGE_HOURS = 12;

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
    return new TextEncoder().encode("estiq-dev-secret-do-not-use-in-prod");
  }
  return new TextEncoder().encode(secret);
}

// `tv` is the user's token version: bumping it in the database signs out every older session.
export async function signSession({ userId, orgId, tokenVersion = 0 }) {
  return new SignJWT({ uid: userId, oid: orgId, tv: tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_DAYS}d`)
    .sign(secretKey());
}

export async function verifySession(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (payload.typ || typeof payload.uid !== "string" || typeof payload.oid !== "string") return null;
    return { userId: payload.uid, orgId: payload.oid, tokenVersion: typeof payload.tv === "number" ? payload.tv : 0 };
  } catch {
    return null;
  }
}

export async function signOpsSession({ adminId, tokenVersion }) {
  return new SignJWT({ typ: "ops", pid: adminId, tv: tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${OPS_MAX_AGE_HOURS}h`)
    .sign(secretKey());
}

export async function verifyOpsSession(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (payload.typ !== "ops" || typeof payload.pid !== "string" || typeof payload.tv !== "number") return null;
    return { adminId: payload.pid, tokenVersion: payload.tv };
  } catch {
    return null;
  }
}

const secure = process.env.NODE_ENV === "production";

export const sessionCookieOptions = {
  httpOnly: true,
  secure,
  sameSite: "Lax",
  path: "/",
  maxAge: MAX_AGE_DAYS * 24 * 60 * 60,
};

// Shorter-lived than a workspace session. Path "/" because the console's pages live at /ops and its
// API at /api/ops; on separate domains (OPS_HOST) the cookie is host-only anyway.
export const opsCookieOptions = {
  httpOnly: true,
  secure,
  sameSite: "Strict",
  path: "/",
  maxAge: OPS_MAX_AGE_HOURS * 60 * 60,
};
