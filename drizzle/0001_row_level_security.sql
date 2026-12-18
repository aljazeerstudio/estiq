-- Row-level security: the database itself keeps each company's data to that company.
--
-- Workspace code runs every statement as the restricted role estiq_app with the workspace pinned in
-- the transaction setting app.org_id (lib/db tenantDb). That role owns no tables and can't bypass
-- RLS, so a query that forgets its org filter, or asks for another company's id, sees and changes
-- nothing. The privileged owner connection is kept for sign-in, the ops console and migrations only.
--
-- The role is created without a password. In production it can get one out of band
-- (ALTER ROLE estiq_app LOGIN PASSWORD '<long random>') and the app connects with it as DATABASE_APP_URL.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'estiq_app') THEN
    CREATE ROLE estiq_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;--> statement-breakpoint

-- The owner connection may switch to it (SET LOCAL ROLE), which is how local development and any
-- deployment without DATABASE_APP_URL still get RLS.
GRANT estiq_app TO CURRENT_USER;--> statement-breakpoint

-- The workspace pinned for this transaction; NULL when none is, which matches no rows.
CREATE OR REPLACE FUNCTION public.app_current_org() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.org_id', true), '')::uuid $$;--> statement-breakpoint

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM estiq_app;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO estiq_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_current_org() TO estiq_app;--> statement-breakpoint

-- Workspace data: full access, but only to the pinned workspace's rows.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  departments, roles, users, projects, units, customers, leads, follow_ups, site_visits,
  bookings, payments, activities, wa_messages
TO estiq_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['departments','roles','users','projects','units','customers','leads',
                           'follow_ups','site_visits','bookings','payments','activities','wa_messages']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    -- USING limits what can be read, updated and deleted; WITH CHECK stops rows being written into,
    -- or moved to, another workspace.
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO estiq_app USING (org_id = public.app_current_org()) WITH CHECK (org_id = public.app_current_org())',
      t
    );
  END LOOP;
END $$;--> statement-breakpoint

-- The workspace row itself: read it, and edit its contact details and currency. Its status, plan
-- and subscription are for Estiq Ops only.
GRANT SELECT ON organizations TO estiq_app;--> statement-breakpoint
GRANT UPDATE (name, city, phone, email, rera_number, currency) ON organizations TO estiq_app;--> statement-breakpoint
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY own_workspace ON organizations TO estiq_app
  USING (id = public.app_current_org()) WITH CHECK (id = public.app_current_org());--> statement-breakpoint

-- Estiq staff accounts and their follow-up notes: not reachable from workspace code at all (no
-- grant, and RLS with no policy).
ALTER TABLE ops_admins ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE ops_followups ENABLE ROW LEVEL SECURITY;
