import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-start justify-center px-6 sm:px-16">
      <p className="label text-ink-3">
        <span className="text-accent-ink">(404)</span> Not found
      </p>
      <h1 className="font-display mt-4 text-[clamp(3rem,10vw,9rem)] leading-[0.88]">Nothing here.</h1>
      <Link href="/" className="label mt-10 border-b border-line-strong pb-1 text-ink hover:border-accent">
        Back to Estiq →
      </Link>
    </div>
  );
}
