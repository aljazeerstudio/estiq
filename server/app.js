import "server-only";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { workspace } from "@/server/http";
import { auth } from "@/server/routes/auth";
import { opsRoutes } from "@/server/routes/ops";
import { leadRoutes } from "@/server/routes/leads";
import { followUpRoutes } from "@/server/routes/followups";
import { visitRoutes } from "@/server/routes/visits";
import { customerRoutes } from "@/server/routes/customers";
import { propertyRoutes } from "@/server/routes/properties";
import { bookingRoutes } from "@/server/routes/bookings";
import { whatsappRoutes } from "@/server/routes/whatsapp";
import { peopleRoutes } from "@/server/routes/people";
import { workspaceRoutes } from "@/server/routes/workspace";
import { insightRoutes } from "@/server/routes/insights";

/**
 * The whole Estiq API. Next.js serves it from app/api/[[...route]]/route.js.
 *
 *   /api/auth/*      workspace sign-in, profile, password
 *   /api/ops/*       Estiq Ops: workspaces, plans and trials, follow-ups, the Ops team
 *   /api/*           everything else needs a signed-in workspace user (and a live subscription)
 */
const app = new Hono().basePath("/api");

// Browsers only send cookies to us from our own pages; refuse cross-site writes outright.
app.use(async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    const site = c.req.header("sec-fetch-site");
    if (site && !["same-origin", "none"].includes(site)) throw new HTTPException(403, { message: "Cross-site request refused" });
    if (origin) {
      const host = c.req.header("x-forwarded-host") ?? c.req.header("host");
      if (new URL(origin).host !== host) throw new HTTPException(403, { message: "Cross-site request refused" });
    }
  }
  await next();
});

app.route("/auth", auth);
app.route("/ops", opsRoutes);

const tenant = new Hono();
tenant.use(workspace());
tenant.route("/", insightRoutes);
tenant.route("/", workspaceRoutes);
tenant.route("/leads", leadRoutes);
tenant.route("/follow-ups", followUpRoutes);
tenant.route("/visits", visitRoutes);
tenant.route("/customers", customerRoutes);
tenant.route("/", propertyRoutes);
tenant.route("/bookings", bookingRoutes);
tenant.route("/whatsapp", whatsappRoutes);
tenant.route("/", peopleRoutes);
app.route("/", tenant);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json({ error: err.message, code: err.cause?.code ?? null }, err.status);
  }
  console.error("[api]", c.req.method, c.req.path, err);
  return c.json({ error: "Something went wrong on our side. Please try again." }, 500);
});

export default app;
