import {
  pgTable,
  uuid,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  date,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// ---------- Enums ----------

export const opsRoleEnum = pgEnum("ops_role", ["admin", "staff"]);
export const workspaceStatusEnum = pgEnum("workspace_status", ["active", "suspended"]);
export const planEnum = pgEnum("plan", ["essential", "professional", "elite"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["trial", "active", "past_due", "cancelled"]);

export const leadStatusEnum = pgEnum("lead_status", [
  "new",
  "contacted",
  "qualified",
  "visit_scheduled",
  "visited",
  "negotiation",
  "won",
  "lost",
]);
export const temperatureEnum = pgEnum("lead_temperature", ["hot", "warm", "cold"]);
export const followUpTypeEnum = pgEnum("follow_up_type", ["call", "whatsapp", "email", "meeting"]);
export const followUpStatusEnum = pgEnum("follow_up_status", ["pending", "done", "cancelled"]);
export const visitStatusEnum = pgEnum("visit_status", ["scheduled", "completed", "cancelled", "no_show"]);
export const interestEnum = pgEnum("visit_interest", ["high", "medium", "low"]);
export const projectTypeEnum = pgEnum("project_type", ["apartments", "villas", "plots", "commercial", "mixed"]);
export const projectStatusEnum = pgEnum("project_status", ["upcoming", "under_construction", "ready_to_move", "completed"]);
export const unitStatusEnum = pgEnum("unit_status", ["available", "hold", "booked", "sold", "blocked"]);
export const bookingStatusEnum = pgEnum("booking_status", ["booked", "agreement", "registered", "cancelled"]);
export const messageDirectionEnum = pgEnum("message_direction", ["in", "out"]);
export const parkingStatusEnum = pgEnum("parking_status", ["available", "allotted", "blocked"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const orgId = () =>
  uuid("org_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" });
const money = (name) => bigint(name, { mode: "number" });

// ---------- Estiq Ops (the platform team) ----------

// Estiq staff who run the ops console: they create client workspaces and manage them. They belong to
// no workspace. The first one is created from the terminal (npm run ops:admin).
//   admin: everything, including suspending workspaces and managing the ops team
//   staff: creates and views workspaces
export const opsAdmins = pgTable(
  "ops_admins",
  {
    id: id(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: opsRoleEnum("role").notNull().default("staff"),
    isActive: boolean("is_active").notNull().default(true),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    tokenVersion: integer("token_version").notNull().default(0),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => opsAdmins.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("ops_admins_email_idx").on(t.email)]
);

// A client workspace: one real-estate company (developer, builder or brokerage).
export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  city: text("city"),
  phone: text("phone"),
  email: text("email"),
  reraNumber: text("rera_number"),
  currency: text("currency").notNull().default("INR"),
  status: workspaceStatusEnum("status").notNull().default("active"),
  // Subscription (see lib/plans.js for prices, limits and features). Billing is recorded by Estiq Ops.
  plan: planEnum("plan").notNull().default("professional"),
  subscriptionStatus: subscriptionStatusEnum("subscription_status").notNull().default("trial"),
  renewsOn: date("renews_on"),
  createdBy: uuid("created_by").references(() => opsAdmins.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

// Estiq Ops' own follow-ups with a workspace (trial conversions, renewals, overdue payments).
// Internal to Ops: workspace code has no grant on this table.
export const opsFollowUps = pgTable(
  "ops_followups",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    adminId: uuid("admin_id").references(() => opsAdmins.id, { onDelete: "set null" }),
    channel: text("channel").notNull().default("call"),
    note: text("note").notNull(),
    nextAt: timestamp("next_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("ops_followups_org_idx").on(t.orgId, t.createdAt)]
);

// ---------- People ----------

export const departments = pgTable(
  "departments",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: createdAt(),
  },
  (t) => [index("departments_org_idx").on(t.orgId)]
);

// permissions: { [module]: "none" | "view" | "manage" } (see lib/permissions.js)
export const roles = pgTable(
  "roles",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    description: text("description"),
    permissions: jsonb("permissions").notNull().default({}),
    scope: text("scope").notNull().default("all"),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("roles_org_idx").on(t.orgId)]
);

// Everyone who signs in to a workspace. The owner is created from Estiq Ops.
export const users = pgTable(
  "users",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    designation: text("designation"),
    passwordHash: text("password_hash").notNull(),
    roleId: uuid("role_id").references(() => roles.id, { onDelete: "set null" }),
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
    isOwner: boolean("is_owner").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    tokenVersion: integer("token_version").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email), index("users_org_idx").on(t.orgId)]
);

// ---------- Inventory ----------

export const projects = pgTable(
  "projects",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    code: text("code"),
    type: projectTypeEnum("type").notNull().default("apartments"),
    status: projectStatusEnum("status").notNull().default("under_construction"),
    city: text("city"),
    locality: text("locality"),
    address: text("address"),
    reraNumber: text("rera_number"),
    possessionDate: date("possession_date"),
    description: text("description"),
    amenities: jsonb("amenities").notNull().default([]),
    // How the project looks in its 3D view, chosen by the workspace (see lib/layouts.js):
    // { type: "highrise" | "midrise" | "villas" | "gated" | "plots" | "commercial", podiumFloors?, columns? }
    layout: jsonb("layout").notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("projects_org_idx").on(t.orgId)]
);

export const units = pgTable(
  "units",
  {
    id: id(),
    orgId: orgId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    tower: text("tower").notNull().default(""),
    unitNo: text("unit_no").notNull(),
    floor: integer("floor").notNull().default(0),
    configuration: text("configuration"),
    areaSqft: integer("area_sqft"),
    price: money("price").notNull().default(0),
    facing: text("facing"),
    status: unitStatusEnum("status").notNull().default("available"),
    createdAt: createdAt(),
  },
  (t) => [
    index("units_org_idx").on(t.orgId),
    index("units_project_idx").on(t.projectId),
    uniqueIndex("units_project_no_idx").on(t.projectId, t.tower, t.unitNo),
  ]
);

// ---------- Sales ----------

export const customers = pgTable(
  "customers",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    city: text("city"),
    pan: text("pan"),
    occupation: text("occupation"),
    notes: text("notes"),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("customers_org_idx").on(t.orgId)]
);

export const leads = pgTable(
  "leads",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    source: text("source"),
    status: leadStatusEnum("status").notNull().default("new"),
    temperature: temperatureEnum("temperature").notNull().default("warm"),
    budgetMin: money("budget_min"),
    budgetMax: money("budget_max"),
    configuration: text("configuration"),
    preferredLocation: text("preferred_location"),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    notes: text("notes"),
    lostReason: text("lost_reason"),
    lastContactedAt: timestamp("last_contacted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("leads_org_idx").on(t.orgId),
    index("leads_assignee_idx").on(t.orgId, t.assignedTo),
    index("leads_status_idx").on(t.orgId, t.status),
  ]
);

export const followUps = pgTable(
  "follow_ups",
  {
    id: id(),
    orgId: orgId(),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
    type: followUpTypeEnum("type").notNull().default("call"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    status: followUpStatusEnum("status").notNull().default("pending"),
    notes: text("notes"),
    outcome: text("outcome"),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("follow_ups_org_idx").on(t.orgId, t.status, t.dueAt)]
);

export const siteVisits = pgTable(
  "site_visits",
  {
    id: id(),
    orgId: orgId(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    status: visitStatusEnum("status").notNull().default("scheduled"),
    interest: interestEnum("interest"),
    pickup: boolean("pickup").notNull().default(false),
    feedback: text("feedback"),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("site_visits_org_idx").on(t.orgId, t.scheduledAt)]
);

export const bookings = pgTable(
  "bookings",
  {
    id: id(),
    orgId: orgId(),
    bookingNo: text("booking_no").notNull(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "restrict" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    bookingDate: date("booking_date").notNull(),
    agreementValue: money("agreement_value").notNull().default(0),
    discount: money("discount").notNull().default(0),
    status: bookingStatusEnum("status").notNull().default("booked"),
    salespersonId: uuid("salesperson_id").references(() => users.id, { onDelete: "set null" }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("bookings_org_idx").on(t.orgId), uniqueIndex("bookings_no_idx").on(t.orgId, t.bookingNo)]
);

// Car parking bays of a project. level: -1, -2 … basements (cellars), 0 ground / stilt, 1+ podium
// decks. A slot is allotted to a booking (status "allotted"), or kept free ("available") or "blocked".
export const parkingSlots = pgTable(
  "parking_slots",
  {
    id: id(),
    orgId: orgId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    level: integer("level").notNull().default(0),
    code: text("code").notNull(),
    type: text("type").notNull().default("covered"),
    price: money("price").notNull().default(0),
    status: parkingStatusEnum("status").notNull().default("available"),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("parking_org_idx").on(t.orgId),
    index("parking_project_idx").on(t.projectId),
    index("parking_booking_idx").on(t.bookingId),
    uniqueIndex("parking_code_idx").on(t.projectId, t.code),
  ]
);

// The payment schedule of a booking: one row per installment, paid in part or in full.
export const payments = pgTable(
  "payments",
  {
    id: id(),
    orgId: orgId(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    dueDate: date("due_date").notNull(),
    amount: money("amount").notNull().default(0),
    paidAmount: money("paid_amount").notNull().default(0),
    paidAt: date("paid_at"),
    mode: text("mode"),
    reference: text("reference"),
    createdAt: createdAt(),
  },
  (t) => [index("payments_org_idx").on(t.orgId, t.dueDate), index("payments_booking_idx").on(t.bookingId)]
);

// ---------- Engage ----------

// The timeline on lead and customer pages.
export const activities = pgTable(
  "activities",
  {
    id: id(),
    orgId: orgId(),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("activities_lead_idx").on(t.orgId, t.leadId), index("activities_customer_idx").on(t.orgId, t.customerId)]
);

// WhatsApp conversations. Demo mode: nothing leaves Estiq; replies are simulated.
export const waMessages = pgTable(
  "wa_messages",
  {
    id: id(),
    orgId: orgId(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    direction: messageDirectionEnum("direction").notNull(),
    body: text("body").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("wa_messages_lead_idx").on(t.orgId, t.leadId, t.createdAt)]
);
