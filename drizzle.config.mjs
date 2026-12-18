import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Same precedence as Next: .env.local wins over .env.
config({ path: ".env.local" });
config();

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.js",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
