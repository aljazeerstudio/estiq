// Formatting shared by the server and the browser. Money is stored in whole rupees (or the
// workspace currency's main unit).

const SYMBOL = { INR: "₹", USD: "$", EUR: "€", GBP: "£", AED: "AED " };

export function money(n, currency = "INR") {
  const v = Number(n ?? 0);
  const sym = SYMBOL[currency] ?? `${currency} `;
  if (currency === "INR") return sym + Math.round(v).toLocaleString("en-IN");
  return sym + Math.round(v).toLocaleString("en-US");
}

// Compact: ₹1.25 Cr, ₹48.5 L, ₹75K (Indian units for INR; K/M/B otherwise).
export function moneyShort(n, currency = "INR") {
  const v = Number(n ?? 0);
  const sym = SYMBOL[currency] ?? `${currency} `;
  const abs = Math.abs(v);
  const fix = (x) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)).replace(/\.?0+$/, "");
  if (currency === "INR") {
    if (abs >= 1e7) return `${sym}${fix(v / 1e7)} Cr`;
    if (abs >= 1e5) return `${sym}${fix(v / 1e5)} L`;
    if (abs >= 1e3) return `${sym}${fix(v / 1e3)}K`;
    return `${sym}${Math.round(v)}`;
  }
  if (abs >= 1e9) return `${sym}${fix(v / 1e9)}B`;
  if (abs >= 1e6) return `${sym}${fix(v / 1e6)}M`;
  if (abs >= 1e3) return `${sym}${fix(v / 1e3)}K`;
  return `${sym}${Math.round(v)}`;
}

export const num = (n) => Number(n ?? 0).toLocaleString("en-IN");

export function date(d, opts) {
  if (!d) return "—";
  const v = typeof d === "string" && d.length === 10 ? new Date(d + "T00:00:00") : new Date(d);
  return v.toLocaleDateString("en-IN", opts ?? { day: "numeric", month: "short", year: "numeric" });
}

export function dateTime(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function time(d) {
  if (!d) return "—";
  return new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function relative(d) {
  if (!d) return "—";
  const diff = new Date(d).getTime() - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60_000) return "just now";
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute");
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), "hour");
  if (abs < 30 * 86_400_000) return rtf.format(Math.round(diff / 86_400_000), "day");
  return date(d);
}

export const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

export const pad2 = (n) => String(n).padStart(2, "0");

// Value for <input type="datetime-local"> in the browser's own timezone.
export function toLocalInput(d) {
  const v = d ? new Date(d) : new Date();
  return `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}T${pad2(v.getHours())}:${pad2(v.getMinutes())}`;
}

export const today = () => {
  const v = new Date();
  return `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}`;
};
