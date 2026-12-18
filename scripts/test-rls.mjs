/**
 * Proves row-level security keeps workspaces apart. Everything runs inside one transaction that is
 * rolled back at the end, so it is safe against any database, production included.
 *
 *   npm run test:rls          (DATABASE_URL from .env.local, else a throwaway embedded database)
 */
import nextEnv from "@next/env";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd());

const ROLE = "estiq_app";
let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failures++;
};

async function connect() {
  if (process.env.DATABASE_URL) {
    const postgres = (await import("postgres")).default;
    const host = new URL(process.env.DATABASE_URL).hostname;
    const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {}, ssl: host === "localhost" || host === "127.0.0.1" ? false : "require" });
    console.log(`Database: ${host}`);
    return {
      inTx: (fn) => sql.begin((tx) => fn((q, p = []) => tx.unsafe(q, p))).catch((e) => (e.message === "rollback" ? null : Promise.reject(e))),
      close: () => sql.end(),
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "estiq-rls-"));
  const db = new PGlite(dir);
  await migrate(drizzle(db), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  console.log("Database: throwaway embedded database (migrations applied)");
  return {
    inTx: (fn) => db.transaction((tx) => fn(async (q, p = []) => (await tx.query(q, p)).rows)).catch((e) => (e.message === "rollback" ? null : Promise.reject(e))),
    close: async () => {
      await db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

const db = await connect();
try {
  await db.inTx(async (q) => {
    const [a] = await q("insert into organizations (name) values ('RLS test A') returning id");
    const [b] = await q("insert into organizations (name) values ('RLS test B') returning id");
    await q("insert into leads (org_id, name) values ($1, 'Lead of A'), ($2, 'Lead of B')", [a.id, b.id]);
    const [projB] = await q("insert into projects (org_id, name) values ($1, 'Project of B') returning id", [b.id]);
    await q("insert into parking_slots (org_id, project_id, code) values ($1, $2, 'B1-01')", [b.id, projB.id]);

    const as = async (org, sql, params = []) => {
      await q("select set_config('role', $1, true), set_config('app.org_id', $2, true)", [ROLE, org]);
      try {
        return await q(sql, params);
      } finally {
        await q("reset role");
      }
    };

    const leadsA = await as(a.id, "select name from leads");
    check(leadsA.length === 1 && leadsA[0].name === "Lead of A", "A sees only its own leads");
    const orgsA = await as(a.id, "select id from organizations");
    check(orgsA.length === 1 && orgsA[0].id === a.id, "A sees only its own workspace row");
    const projA = await as(a.id, "select id from projects");
    check(projA.length === 0, "A sees none of B's projects");
    const parkA = await as(a.id, "select id from parking_slots");
    check(parkA.length === 0, "A sees none of B's parking slots");
    const parkB = await as(b.id, "select id from parking_slots");
    check(parkB.length === 1, "B sees its own parking slots");

    const upd = await as(a.id, "update leads set name = 'hacked' where org_id = $1 returning id", [b.id]);
    check(upd.length === 0, "A cannot update B's leads");

    const none = await as("00000000-0000-0000-0000-000000000000", "select id from leads");
    check(none.length === 0, "An unknown workspace sees nothing");

    // Last: a refused statement aborts the transaction on Postgres.
    let refused = false;
    try {
      await as(a.id, "insert into leads (org_id, name) values ($1, 'smuggled')", [b.id]);
    } catch {
      refused = true;
    }
    check(refused, "A cannot insert rows into B");
    throw new Error("rollback");
  });

  // Separate transaction: settings the role may not touch.
  await db.inTx(async (q) => {
    const [a] = await q("insert into organizations (name) values ('RLS test C') returning id");
    await q("select set_config('role', $1, true), set_config('app.org_id', $2, true)", [ROLE, a.id]);
    let refused = false;
    try {
      await q("update organizations set plan = 'elite', subscription_status = 'active'");
    } catch {
      refused = true;
    }
    check(refused, "A workspace cannot change its own plan or subscription");
    throw new Error("rollback");
  });

  await db.inTx(async (q) => {
    await q("select set_config('role', $1, true), set_config('app.org_id', '', true)", [ROLE]);
    let refused = false;
    try {
      await q("select id from ops_admins");
    } catch {
      refused = true;
    }
    check(refused, "Workspace code cannot read Estiq Ops accounts");
    throw new Error("rollback");
  });
} finally {
  await db.close();
}

console.log(failures ? `\n${failures} check(s) failed` : "\nAll row-level security checks passed");
process.exitCode = failures ? 1 : 0;
