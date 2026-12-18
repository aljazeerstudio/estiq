// Estiq subscription plans. Prices are per workspace per month, in rupees.
// Limits of null mean unlimited. `features` lists the modules a plan unlocks beyond the core CRM
// (leads, customers, follow-ups, site visits, properties, bookings & payments, employees).
// Edit this file to change what each plan includes; the API and the UI both read it.

export const PLANS = {
  essential: {
    key: "essential",
    name: "Essential",
    price: 1299,
    tagline: "For a small team selling one or two projects.",
    users: 5,
    projects: 2,
    features: [],
  },
  professional: {
    key: "professional",
    name: "Professional",
    price: 2799,
    tagline: "For growing sales teams with several projects.",
    users: 15,
    projects: 10,
    features: ["reports", "whatsapp", "customRoles"],
  },
  elite: {
    key: "elite",
    name: "Elite",
    price: 6499,
    tagline: "For developers and brokerages at scale.",
    users: null,
    projects: null,
    features: ["reports", "whatsapp", "customRoles"],
  },
};

export const PLAN_KEYS = Object.keys(PLANS);

export const FEATURE_LABELS = {
  reports: "Reports & analytics",
  whatsapp: "WhatsApp inbox",
  customRoles: "Custom departments & roles",
};

// Modules that a plan has to unlock. Everything else is core.
export const MODULE_FEATURE = { reports: "reports", whatsapp: "whatsapp" };

export const planOf = (key) => PLANS[key] ?? PLANS.essential;

export function hasFeature(planKey, feature) {
  return planOf(planKey).features.includes(feature);
}

// The cheapest plan that includes a feature, for "Upgrade to …" hints.
export function planFor(feature) {
  return PLAN_KEYS.map((k) => PLANS[k]).find((p) => p.features.includes(feature)) ?? PLANS.elite;
}

export const SUBSCRIPTION_STATUSES = ["trial", "active", "past_due", "cancelled"];
export const TRIAL_DAYS = 7;

const DAY = 86_400_000;
const endOfDay = (d) => new Date(d + "T23:59:59");

// Where a workspace stands with its subscription. `renewsOn` is the trial's last day while on trial,
// and the next renewal date once paying.
//   blocked: trial over or cancelled; users see the subscribe screen and the API refuses work.
//   banner:  something to show across the top of the dashboard.
export function subscriptionState(org, now = Date.now()) {
  const plan = planOf(org.plan);
  const status = org.subscriptionStatus;
  const daysLeft = org.renewsOn ? Math.ceil((endOfDay(org.renewsOn).getTime() - now) / DAY) : null;

  if (status === "cancelled") {
    return { plan, status, daysLeft, blocked: true, reason: "Your Estiq subscription has been cancelled." };
  }
  if (status === "trial") {
    if (daysLeft !== null && daysLeft <= 0) {
      return { plan, status, daysLeft: 0, blocked: true, reason: `Your ${TRIAL_DAYS}-day free trial has ended.` };
    }
    return {
      plan,
      status,
      daysLeft,
      blocked: false,
      banner: { tone: daysLeft !== null && daysLeft <= 2 ? "warn" : "info", text: `Free trial · ${daysLeft ?? TRIAL_DAYS} day${daysLeft === 1 ? "" : "s"} left on ${plan.name}` },
    };
  }
  if (status === "past_due") {
    return { plan, status, daysLeft, blocked: false, banner: { tone: "bad", text: `Payment for ${plan.name} is overdue. Contact Estiq to keep your workspace running.` } };
  }
  return { plan, status, daysLeft, blocked: false };
}

// How Estiq Ops sees a workspace: one label, a tone, and whether it belongs in the follow-up queue.
// An expired trial reads as suspended without anyone flipping a switch.
export function accountStanding(org, now = Date.now()) {
  const s = subscriptionState(org, now);
  if (org.status === "suspended") return { ...s, key: "suspended", label: "Suspended", tone: "bad", followUp: true };
  if (s.status === "trial" && s.blocked) return { ...s, key: "trial_ended", label: "Suspended · trial ended", tone: "bad", followUp: true };
  if (s.status === "trial" && s.daysLeft !== null && s.daysLeft <= 2)
    return { ...s, key: "trial_ending", label: `Trial ends in ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"}`, tone: "warn", followUp: true };
  if (s.status === "trial") return { ...s, key: "trial", label: `Trial · ${s.daysLeft ?? TRIAL_DAYS} days left`, tone: "accent", followUp: false };
  if (s.status === "past_due") return { ...s, key: "past_due", label: "Payment overdue", tone: "bad", followUp: true };
  if (s.status === "cancelled") return { ...s, key: "cancelled", label: "Cancelled", tone: "neutral", followUp: true };
  return { ...s, key: "active", label: "Active", tone: "good", followUp: false };
}

// Calendar dates (YYYY-MM-DD) in local time.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function addDays(days, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

export function addMonths(months, from = new Date()) {
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return ymd(d);
}

// The last day of a trial that starts today: today counts as day 1.
export const trialEndsOn = (from = new Date()) => addDays(TRIAL_DAYS - 1, from);
