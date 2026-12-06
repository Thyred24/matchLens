// Display helpers shared by server and client components. They only format values; no model logic here.
const nf0 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const pct1 = new Intl.NumberFormat("tr-TR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct0 = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 0 });

export const formatNumber = (value) => (Number.isFinite(Number(value)) ? nf0.format(Number(value)) : "—");
export const formatElo = (value) => nf0.format(Math.round(Number(value) || 0));
export const formatPercent = (value) => (Number.isFinite(value) ? pct1.format(value) : "—");
export const formatPercent0 = (value) => (Number.isFinite(value) ? pct0.format(value) : "—");
export const signed = (value) => (value == null || !Number.isFinite(value) ? "—" : `${value > 0 ? "+" : ""}${Math.round(value)}`);

export function marketLabel(market, match) {
  return String(market || "")
    .split(" + ")
    .map((part) => (part === "MS1" ? `${match?.home} kazanır` : part === "MS2" ? `${match?.away} kazanır` : part))
    .join(" + ");
}

export function formatDateTime(value, options = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", ...options }).format(date);
}

export function relativeTime(value, now = Date.now()) {
  const time = Date.parse(value || "");
  if (!Number.isFinite(time)) return "Hiç";
  const diff = Math.round((time - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat("tr-TR", { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(diff, "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return formatDateTime(value, { day: "numeric", month: "short", year: "numeric" });
}

export const istanbulToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
