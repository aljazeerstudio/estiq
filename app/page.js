import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { PLANS, PLAN_KEYS, TRIAL_DAYS } from "@/lib/plans";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { money } from "@/lib/format";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Skyline } from "@/components/skyline";
import { DemoTwin } from "@/components/demo-twin";

export const metadata = {
  title: "Estiq · The real estate CRM",
  description: "Leads, site visits, follow-ups, live 3D inventory, bookings and collections for developers and brokerages.",
};

const TOTAL = 7;
const n = (i) => `(${String(i).padStart(2, "0")})`;

const CAPABILITIES = [
  ["Leads", "Every enquiry from 99acres, MagicBricks, Housing.com, ads, walk-ins and referrals lands in one list: hot, warm or cold, assigned and never lost."],
  ["Follow-ups", "Overdue, today and upcoming. Log the outcome and the next call in one step, so no buyer goes quiet."],
  ["Site visits", "Book walkthroughs, arrange pickups, capture interest and feedback the same day. Visits move the lead forward on their own."],
  ["Inventory in 3D", "Projects, towers and units with live availability, drawn as a digital twin you can orbit, floor by floor."],
  ["Bookings & collections", "Construction-linked payment plans, installments, receipts and an aging view of everything overdue."],
  ["Reports", "Source ROI, team leaderboard, sell-through per project and why leads were lost. No report builder needed."],
];

const PROCESS = [
  ["Capture", "Portals, ads and walk-ins arrive as leads, with budget, configuration and project."],
  ["Qualify", "Call, WhatsApp and follow up until the buyer is ready to visit."],
  ["Visit", "Host the site visit and record how it went."],
  ["Book", "Pick the unit on the 3D inventory, set the payment plan, take the booking amount."],
  ["Collect", "Track every installment to registration."],
];

function Section({ i, label, children, className, id }) {
  return (
    <section id={id} className={`border-t border-line ${className ?? ""}`}>
      <div className="mx-auto max-w-[120rem] px-[clamp(1.25rem,3.6vw,3.5rem)] py-[clamp(4rem,9vw,8rem)]">
        <div className="mb-[clamp(2rem,5vw,4rem)] flex items-baseline justify-between">
          <p className="label text-ink-3">
            <span className="text-accent-ink">{n(i)}</span> {label}
          </p>
          <p className="label text-ink-3">
            {String(i).padStart(2, "0")} / {String(TOTAL).padStart(2, "0")}
          </p>
        </div>
        {children}
      </div>
    </section>
  );
}

export default async function Home() {
  const store = await cookies();
  const signedIn = Boolean(await verifySession(store.get(SESSION_COOKIE)?.value));
  const app = process.env.APP_HOST ? `https://${process.env.APP_HOST}` : "";
  const cta = signedIn ? { href: `${app}/dashboard`, label: "Open dashboard" } : { href: `${app}/login`, label: "Sign in" };

  return (
    <div className="min-h-screen">
      {/* Header: logo, section links, theme, sign in */}
      <header className="fixed inset-x-0 top-0 z-40">
        <div className="pointer-events-none absolute inset-0 h-28 bg-[linear-gradient(180deg,var(--bg)_0%,color-mix(in_oklab,var(--bg)_70%,transparent)_45%,transparent_100%)]" />
        <div className="relative mx-auto flex h-[4.5rem] max-w-[120rem] items-center justify-between gap-6 px-[clamp(1.25rem,3.6vw,3.5rem)]">
          <Link href="/" aria-label="Estiq">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-8 md:flex">
            {[
              ["#product", "Product"],
              ["#inventory", "3D inventory"],
              ["#process", "How it works"],
              ["#plans", "Plans"],
            ].map(([href, l]) => (
              <a key={href} href={href} className="label text-ink-3 transition-colors hover:text-ink">
                {l}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle className="hidden sm:inline-flex" />
            <Link href={cta.href} className="inline-flex h-10 items-center gap-2 border border-ink bg-ink px-4 text-sm font-medium text-inverse transition-colors hover:bg-ink/85">
              {cta.label} <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* (01) Hero */}
        <section className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden">
          <Skyline scroll className="absolute inset-0 -z-10" />
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_35%,var(--bg)_96%)]" aria-hidden />
          <div className="mx-auto w-full max-w-[120rem] px-[clamp(1.25rem,3.6vw,3.5rem)] pb-[clamp(2rem,5vw,4rem)]">
            <p className="label text-ink-3">
              <span className="text-accent-ink">{n(1)}</span> The real estate CRM
            </p>
            <h1 className="font-display mt-5 text-[clamp(3.6rem,13.2vw,15.5rem)] leading-[0.86]">
              <span className="reveal">
                <span>Sell every</span>
              </span>
              <span className="reveal">
                <span style={{ animationDelay: "110ms" }}>
                  unit<span className="text-accent">.</span>
                </span>
              </span>
            </h1>
            <div className="mt-[clamp(1.5rem,4vw,3rem)] grid items-end gap-8 border-t border-line pt-6 md:grid-cols-[1.2fr_1fr_auto]">
              <p className="max-w-xl text-[clamp(1.125rem,1.45vw,1.4rem)] leading-[1.45] text-ink-2">
                Estiq runs the sales floor of developers and brokerages: leads, site visits, follow-ups, live 3D inventory, bookings and collections.
              </p>
              <div className="flex items-center gap-4">
                <span className="relative h-12 w-px overflow-hidden bg-line-strong">
                  <span className="absolute inset-x-0 top-0 h-3 bg-accent" style={{ animation: "tick 2.4s var(--ease-in-out) infinite" }} />
                </span>
                <span className="label text-ink-3">
                  Scroll
                  <br />
                  to explore
                </span>
              </div>
              <Link href={cta.href} className="inline-flex h-12 items-center gap-3 border border-ink bg-ink px-6 text-[0.95rem] font-medium text-inverse hover:bg-ink/85">
                {signedIn ? "Open dashboard" : "Sign in to your workspace"} <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>

        {/* (02) Positioning */}
        <Section i={2} label="Positioning">
          <p className="font-display max-w-[22ch] text-[clamp(2.1rem,4.9vw,5.25rem)] leading-[0.98]">
            Built for people who sell homes, villas, plots and offices<span className="text-ink-3">, not for every industry at once.</span>
          </p>
          <div className="mt-[clamp(2rem,5vw,4rem)] grid gap-8 md:grid-cols-3">
            {[
              ["One workspace per company", "Each developer or brokerage gets its own workspace, kept apart at the database level."],
              ["Set up by Estiq", "We create your workspace and admin login. Your admin adds the team, roles and departments."],
              [`${TRIAL_DAYS}-day free trial`, "Every workspace starts with a full trial of its plan. Keep your data when you subscribe."],
            ].map(([t, b]) => (
              <div key={t} className="border-t border-line pt-5">
                <p className="text-[1.05rem] font-medium">{t}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-3">{b}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* (03) Capabilities */}
        <Section i={3} label="Capabilities" id="product">
          <ol className="border-b border-line">
            {CAPABILITIES.map(([title, body], i) => (
              <li key={title} className="group grid gap-3 border-t border-line py-7 transition-colors md:grid-cols-[120px_1fr_1.1fr] md:items-baseline md:gap-8">
                <span className="label text-ink-3 transition-colors group-hover:text-accent-ink">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="font-display text-[clamp(1.45rem,2.3vw,2.2rem)] leading-[1.1] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2">{title}</h3>
                <p className="max-w-xl text-[0.95rem] leading-relaxed text-ink-3">{body}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* (04) 3D inventory */}
        <Section i={4} label="Digital twin" id="inventory">
          <div className="mb-10 grid gap-8 md:grid-cols-[1.2fr_1fr] md:items-end">
            <h2 className="font-display text-[clamp(2.1rem,4.9vw,5.25rem)] leading-[0.98]">Your inventory, in three dimensions.</h2>
            <p className="max-w-md text-[0.95rem] leading-relaxed text-ink-3">
              Tell Estiq what you&apos;re building (high-rise towers, a gated villa community, plots or a commercial podium) and every unit appears as it stands: available, booked, sold or on hold. Orbit it, isolate a floor, click a unit to book it.
            </p>
          </div>
          <DemoTwin />
        </Section>

        {/* (05) Process */}
        <Section i={5} label="How it works" id="process">
          <div className="grid gap-px border border-line bg-line md:grid-cols-5">
            {PROCESS.map(([t, b], i) => (
              <div key={t} className="flex min-h-[240px] flex-col justify-between bg-bg p-6">
                <span className="label text-accent-ink">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <p className="font-display text-3xl">{t}</p>
                  <p className="mt-3 text-sm leading-relaxed text-ink-3">{b}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* (06) Plans */}
        <Section i={6} label="Plans" id="plans">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <h2 className="font-display text-[clamp(2.1rem,4.9vw,5.25rem)] leading-[0.98]">Start with {TRIAL_DAYS} days free.</h2>
            <p className="label text-ink-3">Per workspace · per month · activated by Estiq</p>
          </div>
          <div className="grid gap-px border border-line bg-line md:grid-cols-3">
            {PLAN_KEYS.map((k, i) => {
              const p = PLANS[k];
              const featured = k === "professional";
              return (
                <div key={k} className={`flex flex-col p-6 lg:p-8 ${featured ? "bg-surface-2" : "bg-bg"}`}>
                  <div className="flex items-center justify-between">
                    <span className="label text-ink-3">{n(i + 1)}</span>
                    {featured && <span className="label text-accent-ink">Most chosen</span>}
                  </div>
                  <p className="font-display mt-8 text-4xl">{p.name}</p>
                  <p className="mt-1 text-sm text-ink-3">{p.tagline}</p>
                  <p className="font-display tabular mt-10 text-[clamp(2.6rem,4vw,3.6rem)] leading-none">
                    {money(p.price)}
                    <span className="ml-1 font-sans text-sm font-normal text-ink-3">/mo</span>
                  </p>
                  <ul className="mt-8 space-y-2.5 border-t border-line pt-6 text-sm text-ink-2">
                    <li>{p.users ? `Up to ${p.users} users` : "Unlimited users"}</li>
                    <li>{p.projects ? `Up to ${p.projects} projects` : "Unlimited projects"}</li>
                    <li>Leads, follow-ups & site visits</li>
                    <li>3D inventory, bookings & payments</li>
                    <li className={p.features.includes("reports") ? "" : "text-ink-3 line-through"}>Reports & analytics</li>
                    <li className={p.features.includes("whatsapp") ? "" : "text-ink-3 line-through"}>WhatsApp inbox</li>
                    <li className={p.features.includes("customRoles") ? "" : "text-ink-3 line-through"}>Custom departments & roles</li>
                  </ul>
                </div>
              );
            })}
          </div>
        </Section>

        {/* (07) Closing */}
        <Section i={7} label="Begin">
          <h2 className="font-display text-[clamp(3rem,10vw,10rem)] leading-[0.88]">
            Your sales floor,
            <br />
            in one place<span className="text-accent">.</span>
          </h2>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-6 border-t border-line pt-6">
            <p className="max-w-md text-sm text-ink-3">Workspaces are created for each company by the Estiq team. Already have one? Sign in with the email your admin set up.</p>
            <Link href={cta.href} className="group inline-flex items-center gap-3 text-[clamp(1.2rem,2vw,1.6rem)]">
              <span className="border-b border-line-strong pb-1 transition-colors group-hover:border-accent">{signedIn ? "Open dashboard" : "Sign in"}</span>
              <ArrowUpRight size={22} className="transition-transform duration-500 group-hover:-translate-y-1 group-hover:translate-x-1" />
            </Link>
          </div>
        </Section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[120rem] flex-wrap items-center justify-between gap-3 px-[clamp(1.25rem,3.6vw,3.5rem)] py-6">
          <Logo />
          <span className="label text-ink-3">© Estiq · Powered by Lasan Labs</span>
        </div>
      </footer>
    </div>
  );
}
