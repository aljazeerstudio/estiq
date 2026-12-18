import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = defineConfig([
  ...nextVitals,
  // The owner connection bypasses row-level security. Workspace code must use tenantDb(org.id)
  // (in Hono routes: c.get("db")); only sign-in, the ops console and the database layer may reach past it.
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/db",
              importNames: ["getAdminDb"],
              message: "getAdminDb bypasses row-level security. Use tenantDb(org.id) for workspace data.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["server/routes/auth.js", "server/routes/ops.js", "lib/ops.js", "lib/db/**"],
    rules: { "no-restricted-imports": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".data/**"]),
]);

export default eslintConfig;
