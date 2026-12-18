CREATE TYPE "public"."parking_status" AS ENUM('available', 'allotted', 'blocked');--> statement-breakpoint
CREATE TABLE "parking_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"level" integer DEFAULT 0 NOT NULL,
	"code" text NOT NULL,
	"type" text DEFAULT 'covered' NOT NULL,
	"price" bigint DEFAULT 0 NOT NULL,
	"status" "parking_status" DEFAULT 'available' NOT NULL,
	"booking_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "parking_slots" ADD CONSTRAINT "parking_slots_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parking_slots" ADD CONSTRAINT "parking_slots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parking_slots" ADD CONSTRAINT "parking_slots_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "parking_org_idx" ON "parking_slots" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "parking_project_idx" ON "parking_slots" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "parking_booking_idx" ON "parking_slots" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX "parking_code_idx" ON "parking_slots" USING btree ("project_id","code");--> statement-breakpoint

-- Row-level security, as for every workspace table (see 0001_row_level_security.sql).
GRANT SELECT, INSERT, UPDATE, DELETE ON parking_slots TO estiq_app;--> statement-breakpoint
ALTER TABLE parking_slots ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_isolation ON parking_slots TO estiq_app
  USING (org_id = public.app_current_org()) WITH CHECK (org_id = public.app_current_org());