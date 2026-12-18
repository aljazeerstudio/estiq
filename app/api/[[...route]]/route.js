import app from "@/server/app";

// Every /api request is handed to the Hono app (server/app.js). It needs Node (Postgres, bcrypt).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handle = (request) => app.fetch(request);

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
