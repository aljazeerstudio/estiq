// Shared by the API (enforcement) and the UI (what to show). A role grants each module one level:
//   none    module hidden, API refuses
//   view    read only
//   manage  create, edit and delete
// A role's scope decides which sales records its people see: "all", or "own" (assigned to them).
// The workspace owner (created from Estiq Ops) always has every module at manage, scope all.

export const MODULES = [
  { key: "leads", label: "Leads" },
  { key: "customers", label: "Customers" },
  { key: "followups", label: "Follow-ups" },
  { key: "visits", label: "Site visits" },
  { key: "properties", label: "Properties" },
  { key: "bookings", label: "Bookings & payments" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "reports", label: "Reports" },
  { key: "employees", label: "Employees" },
  { key: "settings", label: "Departments, roles & settings" },
];

export const LEVELS = ["none", "view", "manage"];
const RANK = { none: 0, view: 1, manage: 2 };

const all = (level) => Object.fromEntries(MODULES.map((m) => [m.key, level]));

export const DEFAULT_ROLES = [
  {
    name: "Administrator",
    description: "Full access to everything in the workspace.",
    scope: "all",
    isSystem: true,
    permissions: all("manage"),
  },
  {
    name: "Sales manager",
    description: "Runs the sales team: every lead, visit and booking.",
    scope: "all",
    isSystem: false,
    permissions: { ...all("manage"), employees: "view", settings: "none" },
  },
  {
    name: "Sales executive",
    description: "Works their own leads, follow-ups and site visits.",
    scope: "own",
    isSystem: false,
    permissions: {
      ...all("none"),
      leads: "manage",
      customers: "manage",
      followups: "manage",
      visits: "manage",
      properties: "view",
      bookings: "view",
      whatsapp: "manage",
    },
  },
  {
    name: "Accounts",
    description: "Bookings, payment schedules and collections.",
    scope: "all",
    isSystem: false,
    permissions: { ...all("none"), customers: "view", properties: "view", bookings: "manage", reports: "view" },
  },
];

export function permissionsFor(user, role) {
  if (user?.isOwner) return { permissions: all("manage"), scope: "all" };
  if (!role) return { permissions: all("none"), scope: "own" };
  const perms = { ...all("none"), ...(role.permissions ?? {}) };
  return { permissions: perms, scope: role.scope === "own" ? "own" : "all" };
}

export function can(permissions, module, level = "view") {
  return (RANK[permissions?.[module]] ?? 0) >= RANK[level];
}
