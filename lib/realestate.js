// Vocabulary shared by the API and the UI.

export const LEAD_STATUSES = [
  { key: "new", label: "New", tone: "accent" },
  { key: "contacted", label: "Contacted", tone: "neutral" },
  { key: "qualified", label: "Qualified", tone: "neutral" },
  { key: "visit_scheduled", label: "Visit scheduled", tone: "warn" },
  { key: "visited", label: "Visited", tone: "warn" },
  { key: "negotiation", label: "Negotiation", tone: "warn" },
  { key: "won", label: "Won", tone: "good" },
  { key: "lost", label: "Lost", tone: "bad" },
];
export const OPEN_LEAD_STATUSES = LEAD_STATUSES.filter((s) => !["won", "lost"].includes(s.key)).map((s) => s.key);
export const leadStatus = (k) => LEAD_STATUSES.find((s) => s.key === k) ?? LEAD_STATUSES[0];

export const TEMPERATURES = [
  { key: "hot", label: "Hot", tone: "bad" },
  { key: "warm", label: "Warm", tone: "warn" },
  { key: "cold", label: "Cold", tone: "neutral" },
];

export const LEAD_SOURCES = [
  "Website",
  "99acres",
  "MagicBricks",
  "Housing.com",
  "Facebook Ads",
  "Google Ads",
  "Walk-in",
  "Referral",
  "Channel partner",
  "WhatsApp",
];

export const CONFIGURATIONS = ["1 BHK", "2 BHK", "3 BHK", "4 BHK", "5 BHK", "Penthouse", "Villa", "Plot", "Shop", "Office"];
export const FACINGS = ["North", "East", "West", "South", "North-East", "North-West", "South-East", "South-West"];

export const FOLLOW_UP_TYPES = [
  { key: "call", label: "Call" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "email", label: "Email" },
  { key: "meeting", label: "Meeting" },
];

export const VISIT_STATUSES = [
  { key: "scheduled", label: "Scheduled", tone: "accent" },
  { key: "completed", label: "Completed", tone: "good" },
  { key: "cancelled", label: "Cancelled", tone: "neutral" },
  { key: "no_show", label: "No show", tone: "bad" },
];

export const PROJECT_TYPES = [
  { key: "apartments", label: "Apartments" },
  { key: "villas", label: "Villas" },
  { key: "plots", label: "Plots" },
  { key: "commercial", label: "Commercial" },
  { key: "mixed", label: "Mixed use" },
];

export const PROJECT_STATUSES = [
  { key: "upcoming", label: "Upcoming", tone: "neutral" },
  { key: "under_construction", label: "Under construction", tone: "warn" },
  { key: "ready_to_move", label: "Ready to move", tone: "good" },
  { key: "completed", label: "Completed", tone: "neutral" },
];

export const UNIT_STATUSES = [
  { key: "available", label: "Available", tone: "good" },
  { key: "hold", label: "On hold", tone: "warn" },
  { key: "booked", label: "Booked", tone: "accent" },
  { key: "sold", label: "Sold", tone: "neutral" },
  { key: "blocked", label: "Blocked", tone: "bad" },
];

export const BOOKING_STATUSES = [
  { key: "booked", label: "Booked", tone: "accent" },
  { key: "agreement", label: "Agreement signed", tone: "warn" },
  { key: "registered", label: "Registered", tone: "good" },
  { key: "cancelled", label: "Cancelled", tone: "bad" },
];

// Parking. Levels: -1, -2 … basements (cellars); 0 ground / stilt; 1, 2 … podium decks.
export const PARKING_TYPES = [
  { key: "covered", label: "Covered" },
  { key: "open", label: "Open" },
  { key: "ev", label: "EV-ready" },
  { key: "tandem", label: "Tandem" },
  { key: "visitor", label: "Visitor" },
];
export const PARKING_STATUSES = [
  { key: "available", label: "Available", tone: "good" },
  { key: "allotted", label: "Allotted", tone: "accent" },
  { key: "blocked", label: "Blocked", tone: "neutral" },
];
export const levelCode = (level) => (level < 0 ? `B${-level}` : level === 0 ? "G" : `P${level}`);
export const levelName = (level) => (level < 0 ? `Basement ${-level}` : level === 0 ? "Ground / stilt" : `Podium deck ${level}`);

export const PAYMENT_MODES =["UPI", "NEFT / RTGS", "Cheque", "Cash", "Home loan disbursal", "Card"];

// Payment plans: share of the agreement value, and months after booking each installment falls due.
export const PAYMENT_PLANS = {
  clp: {
    label: "Construction linked",
    steps: [
      { label: "Booking amount", pct: 10, months: 0 },
      { label: "On agreement", pct: 15, months: 1 },
      { label: "On plinth", pct: 15, months: 4 },
      { label: "On 4th slab", pct: 15, months: 8 },
      { label: "On 8th slab", pct: 15, months: 12 },
      { label: "On brickwork", pct: 10, months: 16 },
      { label: "On flooring", pct: 10, months: 20 },
      { label: "On possession", pct: 10, months: 24 },
    ],
  },
  down: {
    label: "Down payment",
    steps: [
      { label: "Booking amount", pct: 10, months: 0 },
      { label: "Within 45 days", pct: 85, months: 1 },
      { label: "On possession", pct: 5, months: 12 },
    ],
  },
  flexi: {
    label: "Flexi 20:80",
    steps: [
      { label: "Booking amount", pct: 20, months: 0 },
      { label: "On possession", pct: 80, months: 18 },
    ],
  },
};

export const tone = (list, key) => list.find((s) => s.key === key)?.tone ?? "neutral";
export const label = (list, key) => list.find((s) => s.key === key)?.label ?? key;

export const WA_TEMPLATES = [
  { name: "Greeting", body: "Hi {name}, thank you for your interest in {project}. I'm {agent} from {company}. When would be a good time to talk?" },
  { name: "Site visit confirmation", body: "Hi {name}, your site visit to {project} is confirmed. Our team will be waiting for you. Reply here if you need a pickup." },
  { name: "Brochure", body: "Hi {name}, sharing the brochure, floor plans and price sheet for {project}. Let me know which configuration you'd like to see." },
  { name: "Payment reminder", body: "Dear {name}, a gentle reminder that your next installment is due soon. Please reach out if you need the bank details again." },
  { name: "Follow-up", body: "Hi {name}, just checking in. Did you get a chance to discuss {project} with your family? Happy to answer any questions." },
];
