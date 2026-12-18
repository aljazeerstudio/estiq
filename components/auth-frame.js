import Link from "next/link";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Skyline } from "@/components/skyline";

/** Split screen: an editorial statement on the left, the form on the right. */
export function AuthFrame({ eyebrow, headline, points = [], product, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <section className="relative isolate hidden flex-col justify-between overflow-hidden border-r border-line bg-[#08090b] p-10 text-[#f4f4f0] lg:flex xl:p-14">
        <Skyline forceDark density={0.8} className="absolute inset-0 -z-10 opacity-90" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(8_9_11/0.55)_0%,rgb(8_9_11/0.1)_40%,rgb(8_9_11/0.85)_100%)]" aria-hidden />
        <div className="flex items-center justify-between">
          <span className="[--accent:#6de7ff]">
            <Logo product={product} />
          </span>
          <span className="label text-[#969aa3]">Real estate CRM</span>
        </div>
        <div>
          <p className="label text-[#969aa3]">
            <span className="text-[#6de7ff]">(00)</span> {eyebrow}
          </p>
          <h1 className="font-display mt-6 text-[clamp(3rem,6.2vw,6.6rem)] leading-[0.88]">
            {headline.map((line, i) => (
              <span key={i} className="reveal">
                <span style={{ animationDelay: `${i * 90}ms` }}>{line}</span>
              </span>
            ))}
          </h1>
          <div className="mt-12 grid grid-cols-3 border-t border-white/15">
            {points.map((p, i) => (
              <div key={p} className="border-r border-white/15 pr-4 pt-4 last:border-r-0 [&:not(:first-child)]:pl-4">
                <p className="label text-[#6de7ff]">{String(i + 1).padStart(2, "0")}</p>
                <p className="mt-2 text-sm text-[#c9cbcf]">{p}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-end justify-between">
          <span className="label text-[#969aa3]">Powered by Lasan Labs</span>
          <span className="relative h-14 w-px overflow-hidden bg-white/15">
            <span className="absolute inset-x-0 top-0 h-3 bg-[#6de7ff]" style={{ animation: "tick 2.4s var(--ease-in-out) infinite" }} />
          </span>
        </div>
      </section>

      <section className="flex min-h-screen flex-col">
        <div className="flex h-16 items-center justify-between px-6 sm:px-10">
          <Link href="/" className="lg:invisible">
            <Logo product={product} />
          </Link>
          <ThemeToggle withLabel />
        </div>
        <div className="flex flex-1 items-center px-6 pb-16 sm:px-10">
          <div className="fade-up mx-auto w-full max-w-[400px]">{children}</div>
        </div>
      </section>
    </div>
  );
}
