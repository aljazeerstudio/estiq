import "server-only";
import { schema } from "@/lib/db";
import { DEFAULT_ROLES } from "@/lib/permissions";
import { LEAD_SOURCES, PAYMENT_PLANS, levelCode } from "@/lib/realestate";
import { hashPassword, temporaryPassword } from "@/lib/passwords";

const DEFAULT_DEPARTMENTS = [
  { name: "Management", description: "Directors and leadership" },
  { name: "Sales", description: "Pre-sales, site visits and closing" },
  { name: "Marketing", description: "Campaigns and lead generation" },
  { name: "Accounts", description: "Bookings, collections and receipts" },
  { name: "CRM & Post-sales", description: "Documentation, registration and handover" },
];

/** Roles and departments every new workspace starts with. Returns their ids by name. */
export async function createWorkspaceDefaults(tx, orgId) {
  const roleRows = await tx
    .insert(schema.roles)
    .values(DEFAULT_ROLES.map((r) => ({ ...r, orgId })))
    .returning({ id: schema.roles.id, name: schema.roles.name });
  const deptRows = await tx
    .insert(schema.departments)
    .values(DEFAULT_DEPARTMENTS.map((d) => ({ ...d, orgId })))
    .returning({ id: schema.departments.id, name: schema.departments.name });
  return {
    roles: Object.fromEntries(roleRows.map((r) => [r.name, r.id])),
    departments: Object.fromEntries(deptRows.map((d) => [d.name, d.id])),
  };
}

// ---------- Sample data ----------

// Deterministic pseudo-random numbers, so every demo workspace looks the same.
function rng(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const FIRST = ["Aarav", "Vivaan", "Aditya", "Ananya", "Diya", "Ishaan", "Kavya", "Rohan", "Meera", "Arjun", "Sneha", "Karthik", "Pooja", "Rahul", "Nisha", "Vikram", "Lakshmi", "Siddharth", "Neha", "Manoj", "Fatima", "Joseph", "Harpreet", "Zoya", "Anil", "Divya", "Suresh", "Priyanka", "Imran", "Gayatri"];
const LAST = ["Sharma", "Iyer", "Reddy", "Nair", "Patel", "Menon", "Gupta", "Rao", "Khan", "Fernandes", "Singh", "Joshi", "Kulkarni", "Das", "Pillai", "Chopra", "Bhat", "Mehta", "Varghese", "Shetty"];
const LOST_REASONS = ["Budget mismatch", "Bought elsewhere", "Location not preferred", "Loan not approved", "Not responding"];

const DAY = 86_400_000;
const at = (daysFromNow, hour = 11) => {
  const d = new Date(Date.now() + daysFromNow * DAY);
  d.setHours(hour, [0, 15, 30, 45][Math.abs(daysFromNow) % 4], 0, 0);
  return d;
};
const ymd = (d) => d.toISOString().slice(0, 10);
const addMonths = (d, m) => {
  const x = new Date(d);
  x.setMonth(x.getMonth() + m);
  return x;
};

const PROJECTS = [
  {
    name: "Meridian Heights",
    code: "MH",
    type: "apartments",
    status: "under_construction",
    city: "Bengaluru",
    locality: "Whitefield",
    reraNumber: "PRM/KA/RERA/1251/446/PR/180321/003812",
    possessionMonths: 20,
    description: "Two towers of 2 and 3 BHK homes with a 40,000 sq ft clubhouse, 5 minutes from the metro.",
    amenities: ["Clubhouse", "Swimming pool", "Gym", "Children's play area", "EV charging", "24x7 security"],
    // A cellar and ground-floor (stilt) parking under the two towers.
    layout: { type: "highrise", podiumFloors: 1, basements: 1 },
    parking: [
      { level: -1, count: 36, type: "covered", price: 350000 },
      { level: -1, count: 4, type: "ev", price: 450000 },
      { level: 0, count: 16, type: "covered", price: 250000 },
    ],
    towers: ["A", "B"],
    floors: 12,
    perFloor: 4,
    mix: [
      { configuration: "2 BHK", areaSqft: 1180, rate: 7600 },
      { configuration: "2 BHK", areaSqft: 1240, rate: 7600 },
      { configuration: "3 BHK", areaSqft: 1620, rate: 7900 },
      { configuration: "3 BHK", areaSqft: 1710, rate: 7900 },
    ],
  },
  {
    name: "Meridian Greens",
    code: "MG",
    type: "villas",
    status: "ready_to_move",
    city: "Bengaluru",
    locality: "Sarjapur Road",
    reraNumber: "PRM/KA/RERA/1251/308/PR/190712/002714",
    possessionMonths: 0,
    description: "Gated community of 4 BHK villas with private gardens.",
    amenities: ["Private garden", "Clubhouse", "Jogging track", "Tennis court"],
    layout: { type: "gated", columns: 6 },
    towers: ["V"],
    floors: 1,
    perFloor: 24,
    mix: [{ configuration: "4 BHK", areaSqft: 3200, rate: 9800 }],
  },
  {
    name: "Meridian Square",
    code: "MS",
    type: "commercial",
    status: "upcoming",
    city: "Bengaluru",
    locality: "Hebbal",
    reraNumber: null,
    possessionMonths: 36,
    description: "Grade-A offices and high-street retail on the airport road.",
    amenities: ["Food court", "Multi-level parking", "Power backup"],
    layout: { type: "commercial", podiumFloors: 2 },
    towers: ["C"],
    floors: 6,
    perFloor: 3,
    mix: [
      { configuration: "Shop", areaSqft: 450, rate: 14500 },
      { configuration: "Office", areaSqft: 1100, rate: 11200 },
      { configuration: "Office", areaSqft: 1600, rate: 11200 },
    ],
  },
];

const TEAM = [
  { name: "Priya Raman", designation: "Sales Manager", role: "Sales manager", dept: "Sales" },
  { name: "Arjun Mehta", designation: "Senior Sales Executive", role: "Sales executive", dept: "Sales" },
  { name: "Sana Qureshi", designation: "Sales Executive", role: "Sales executive", dept: "Sales" },
  { name: "Rahul Verma", designation: "Sales Executive", role: "Sales executive", dept: "Sales" },
  { name: "Deepa Krishnan", designation: "Accounts Executive", role: "Accounts", dept: "Accounts" },
];

/** Fills a new workspace with a realistic sales team, inventory and pipeline. */
export async function seedDemoData(tx, orgId, ownerId, defaults) {
  const r = rng(7);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const tag = orgId.slice(0, 8);

  // Team. They get unknown passwords; an admin resets one from Employees to sign in as them.
  const hash = await hashPassword(temporaryPassword());
  const team = await tx
    .insert(schema.users)
    .values(
      TEAM.map((t) => ({
        orgId,
        name: t.name,
        email: `${t.name.split(" ")[0].toLowerCase()}.${tag}@demo.estiq.in`,
        phone: `+91 98${Math.floor(10000000 + r() * 89999999)}`,
        designation: t.designation,
        passwordHash: hash,
        roleId: defaults.roles[t.role],
        departmentId: defaults.departments[t.dept],
      }))
    )
    .returning({ id: schema.users.id, name: schema.users.name });
  const sellers = [ownerId, ...team.slice(0, 4).map((t) => t.id)];

  // Inventory
  const projectRows = [];
  const unitsByProject = {};
  const parkingByProject = {};
  for (const p of PROJECTS) {
    const [proj] = await tx
      .insert(schema.projects)
      .values({
        orgId,
        name: p.name,
        code: p.code,
        type: p.type,
        status: p.status,
        city: p.city,
        locality: p.locality,
        reraNumber: p.reraNumber,
        possessionDate: ymd(addMonths(new Date(), p.possessionMonths)),
        description: p.description,
        amenities: p.amenities,
        layout: p.layout,
      })
      .returning();
    projectRows.push(proj);
    const unitValues = [];
    for (const tower of p.towers) {
      for (let f = 1; f <= p.floors; f++) {
        for (let u = 1; u <= p.perFloor; u++) {
          const m = p.mix[(u - 1) % p.mix.length];
          const floorPremium = 1 + (p.floors > 1 ? f * 0.004 : 0);
          unitValues.push({
            orgId,
            projectId: proj.id,
            tower,
            unitNo: p.floors > 1 ? `${f}${String(u).padStart(2, "0")}` : String(u).padStart(2, "0"),
            floor: p.floors > 1 ? f : 0,
            configuration: m.configuration,
            areaSqft: m.areaSqft,
            price: Math.round((m.areaSqft * m.rate * floorPremium) / 1000) * 1000,
            facing: pick(["East", "North", "North-East", "West"]),
            status: r() < 0.06 ? "hold" : r() < 0.03 ? "blocked" : "available",
          });
        }
      }
    }
    unitsByProject[proj.id] = await tx.insert(schema.units).values(unitValues).returning();
    if (p.parking) {
      const slots = [];
      const seq = {};
      for (const group of p.parking) {
        for (let i = 0; i < group.count; i++) {
          seq[group.level] = (seq[group.level] ?? 0) + 1;
          slots.push({ orgId, projectId: proj.id, level: group.level, code: `${levelCode(group.level)}-${String(seq[group.level]).padStart(2, "0")}`, type: group.type, price: group.price });
        }
      }
      parkingByProject[proj.id] = await tx.insert(schema.parkingSlots).values(slots).returning();
    }
  }
  const sellable = projectRows.filter((p) => p.status !== "upcoming");

  // Leads, spread over the last ~5 months
  const statusPlan = [
    ...Array(9).fill("new"),
    ...Array(8).fill("contacted"),
    ...Array(7).fill("qualified"),
    ...Array(6).fill("visit_scheduled"),
    ...Array(6).fill("visited"),
    ...Array(5).fill("negotiation"),
    ...Array(9).fill("won"),
    ...Array(7).fill("lost"),
  ];
  const leadValues = statusPlan.map((status, i) => {
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`;
    const project = pick(projectRows);
    const budget = project.type === "villas" ? 30_000_000 : project.type === "commercial" ? 12_000_000 : 11_000_000;
    const daysAgo = status === "new" ? Math.floor(r() * 6) : Math.floor(5 + r() * 140);
    return {
      orgId,
      name,
      phone: `+91 9${Math.floor(100000000 + r() * 899999999)}`,
      email: `${name.split(" ")[0].toLowerCase()}.${name.split(" ")[1].toLowerCase()}${i}@example.com`,
      source: LEAD_SOURCES[Math.floor(Math.pow(r(), 1.4) * LEAD_SOURCES.length)],
      status,
      temperature: ["negotiation", "visited", "visit_scheduled"].includes(status) ? (r() < 0.6 ? "hot" : "warm") : pick(["warm", "cold", "hot", "warm"]),
      budgetMin: Math.round((budget * (0.75 + r() * 0.15)) / 100000) * 100000,
      budgetMax: Math.round((budget * (1 + r() * 0.3)) / 100000) * 100000,
      configuration: project.type === "villas" ? "Villa" : project.type === "commercial" ? pick(["Shop", "Office"]) : pick(["2 BHK", "3 BHK", "3 BHK"]),
      preferredLocation: project.locality,
      projectId: project.id,
      assignedTo: sellers[i % sellers.length],
      lostReason: status === "lost" ? pick(LOST_REASONS) : null,
      lastContactedAt: status === "new" ? null : at(-Math.floor(r() * 10)),
      createdAt: at(-daysAgo, 10),
    };
  });
  const leadRows = await tx.insert(schema.leads).values(leadValues).returning();

  // Follow-ups: some overdue, some today, some upcoming, some done
  const fuValues = [];
  leadRows.forEach((l, i) => {
    if (["won", "lost"].includes(l.status)) return;
    const offset = [-2, -1, 0, 0, 0, 1, 2, 3, 5, 7][i % 10];
    fuValues.push({
      orgId,
      leadId: l.id,
      type: pick(["call", "call", "whatsapp", "meeting", "email"]),
      dueAt: at(offset, 10 + (i % 7)),
      notes: pick(["Share updated price sheet", "Discuss loan eligibility", "Confirm site visit slot", "Call after family discussion", "Send floor plans for 3 BHK"]),
      assignedTo: l.assignedTo,
    });
    if (i % 3 === 0) {
      fuValues.push({
        orgId,
        leadId: l.id,
        type: "call",
        dueAt: at(-6 - (i % 5), 12),
        status: "done",
        outcome: pick(["Interested, wants a site visit", "Asked for a better price", "Will decide next month"]),
        completedAt: at(-6 - (i % 5), 12),
        assignedTo: l.assignedTo,
      });
    }
  });
  if (fuValues.length) await tx.insert(schema.followUps).values(fuValues);

  // Site visits
  const visitValues = [];
  leadRows.forEach((l, i) => {
    const project = l.projectId ?? sellable[0].id;
    if (l.status === "visit_scheduled") {
      visitValues.push({ orgId, leadId: l.id, projectId: project, scheduledAt: at([0, 1, 2, 3, 4, 6][i % 6], 11 + (i % 5)), assignedTo: l.assignedTo, pickup: i % 2 === 0 });
    }
    if (["visited", "negotiation", "won"].includes(l.status)) {
      visitValues.push({
        orgId,
        leadId: l.id,
        projectId: project,
        scheduledAt: at(-Math.floor(3 + r() * 40), 11),
        status: "completed",
        interest: l.status === "visited" ? pick(["high", "medium", "low"]) : "high",
        feedback: pick(["Liked the east-facing units", "Wants a higher floor", "Comparing with another project", "Family loved the clubhouse"]),
        assignedTo: l.assignedTo,
      });
    }
    if (l.status === "lost" && i % 2 === 0) {
      visitValues.push({ orgId, leadId: l.id, projectId: project, scheduledAt: at(-20, 16), status: "no_show", assignedTo: l.assignedTo });
    }
  });
  if (visitValues.length) await tx.insert(schema.siteVisits).values(visitValues);

  // Won leads become customers with bookings and payment schedules
  let bookingSeq = 1001;
  for (const [i, l] of leadRows.filter((x) => x.status === "won").entries()) {
    const projectId = sellable.some((p) => p.id === l.projectId) ? l.projectId : sellable[0].id;
    const unit = unitsByProject[projectId].find((u) => u.status === "available");
    if (!unit) continue;
    unit.status = i % 3 === 0 ? "sold" : "booked";
    const [customer] = await tx
      .insert(schema.customers)
      .values({ orgId, name: l.name, phone: l.phone, email: l.email, city: "Bengaluru", occupation: pick(["IT professional", "Business owner", "Doctor", "Consultant"]), ownerId: l.assignedTo })
      .returning();
    await tx.update(schema.leads).set({ customerId: customer.id }).where(eqId(schema.leads, l.id));
    await tx.update(schema.units).set({ status: unit.status }).where(eqId(schema.units, unit.id));

    const bookedOn = at(-Math.floor(15 + r() * 120));
    const discount = Math.round((unit.price * (r() * 0.03)) / 10000) * 10000;
    const value = unit.price - discount;
    const [booking] = await tx
      .insert(schema.bookings)
      .values({
        orgId,
        bookingNo: `EST-${bookingSeq++}`,
        customerId: customer.id,
        unitId: unit.id,
        projectId,
        leadId: l.id,
        bookingDate: ymd(bookedOn),
        agreementValue: value,
        discount,
        status: unit.status === "sold" ? "registered" : i % 2 ? "agreement" : "booked",
        salespersonId: l.assignedTo,
      })
      .returning();
    // One parking slot with each booking, where the project has parking.
    const freeSlot = parkingByProject[projectId]?.find((s) => s.status === "available" && s.type === "covered");
    if (freeSlot) {
      freeSlot.status = "allotted";
      await tx.update(schema.parkingSlots).set({ status: "allotted", bookingId: booking.id }).where(eqId(schema.parkingSlots, freeSlot.id));
    }
    const plan = PAYMENT_PLANS[projectRows.find((p) => p.id === projectId).status === "ready_to_move" ? "down" : "clp"];
    await tx.insert(schema.payments).values(
      plan.steps.map((s) => {
        const due = addMonths(bookedOn, s.months);
        const amount = Math.round((value * s.pct) / 100);
        const isPast = due.getTime() < Date.now();
        const paid = isPast ? (r() < 0.85 ? amount : Math.round(amount * 0.5)) : 0;
        return {
          orgId,
          bookingId: booking.id,
          label: s.label,
          dueDate: ymd(due),
          amount,
          paidAmount: paid,
          paidAt: paid ? ymd(new Date(Math.min(due.getTime() + 3 * DAY, Date.now()))) : null,
          mode: paid ? pick(["NEFT / RTGS", "Home loan disbursal", "Cheque", "UPI"]) : null,
          reference: paid ? `UTR${Math.floor(1e9 + r() * 8e9)}` : null,
        };
      })
    );
  }

  // Activity timeline and a few WhatsApp conversations
  const acts = [];
  for (const l of leadRows) {
    acts.push({ orgId, leadId: l.id, userId: l.assignedTo, kind: "created", message: `Lead captured from ${l.source}`, createdAt: l.createdAt });
    if (l.status !== "new") acts.push({ orgId, leadId: l.id, userId: l.assignedTo, kind: "status", message: `Status changed to ${l.status.replace("_", " ")}`, createdAt: new Date(l.createdAt.getTime() + 2 * DAY) });
  }
  await tx.insert(schema.activities).values(acts);

  const chatty = leadRows.filter((l) => ["new", "contacted", "qualified", "visit_scheduled", "negotiation"].includes(l.status)).slice(0, 10);
  const msgs = [];
  chatty.forEach((l, i) => {
    const project = projectRows.find((p) => p.id === l.projectId)?.name ?? "our project";
    const base = Date.now() - (i + 1) * 3.3 * 3_600_000;
    msgs.push({ orgId, leadId: l.id, direction: "in", body: `Hi, I saw ${project} on ${l.source}. Is a ${l.configuration ?? "3 BHK"} still available?`, createdAt: new Date(base - 40 * 60000), readAt: new Date(base - 39 * 60000) });
    msgs.push({ orgId, leadId: l.id, direction: "out", userId: l.assignedTo, body: `Hello ${l.name.split(" ")[0]}! Yes, we have a few ${l.configuration ?? ""} units left. Would you like to visit this weekend?`, createdAt: new Date(base - 30 * 60000) });
    if (i % 2 === 0) msgs.push({ orgId, leadId: l.id, direction: "in", body: pick(["Saturday morning works. Can you share the price sheet?", "What's the possession date?", "Is there a home loan tie-up?"]), createdAt: new Date(base), readAt: i % 4 === 0 ? null : new Date(base + 60000) });
  });
  if (msgs.length) await tx.insert(schema.waMessages).values(msgs);
}

// Small helper so this file doesn't need drizzle's eq import at the top for two updates.
import { eq } from "drizzle-orm";
function eqId(table, id) {
  return eq(table.id, id);
}
