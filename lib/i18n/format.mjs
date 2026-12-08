// Locale-aware display formatters. They only format values; no model or membership logic here.
import { intlLocale, normalizeLocale } from "./config.mjs";

const cache = new Map();

/** Formatters bound to one interface language. Results are cached per locale. */
export function makeFormatters(locale) {
  const code = normalizeLocale(locale);
  if (cache.has(code)) return cache.get(code);
  const tag = intlLocale(code);
  const nf0 = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 });
  const pct1 = new Intl.NumberFormat(tag, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pct0 = new Intl.NumberFormat(tag, { style: "percent", maximumFractionDigits: 0 });
  const dash = "—";
  const finite = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
  const dateTime = (value, options = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return dash;
    return new Intl.DateTimeFormat(tag, { timeZone: "Europe/Istanbul", ...options }).format(date);
  };
  const f = {
    locale: code,
    tag,
    number: (value, options) => (finite(value) ? (options ? new Intl.NumberFormat(tag, options).format(Number(value)) : nf0.format(Number(value))) : dash),
    decimal: (value, digits = 1) => (finite(value) ? new Intl.NumberFormat(tag, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value)) : dash),
    elo: (value) => nf0.format(Math.round(Number(value) || 0)),
    percent: (value) => (Number.isFinite(value) ? pct1.format(value) : dash),
    percent0: (value) => (Number.isFinite(value) ? pct0.format(value) : dash),
    signed: (value) => (value == null || !Number.isFinite(value) ? dash : `${value > 0 ? "+" : ""}${Math.round(value)}`),
    dateTime,
    /** Calendar date (YYYY-MM-DD) shown at local noon so the day never shifts. */
    date: (date, options = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) => {
      if (!date) return code === "en" ? "Date not set" : "Tarih belirtilmemiş";
      const d = new Date(`${String(date).slice(0, 10)}T12:00:00`);
      return Number.isNaN(d.getTime()) ? dash : new Intl.DateTimeFormat(tag, options).format(d);
    },
    relative: (value, now = Date.now()) => {
      const time = Date.parse(value || "");
      if (!Number.isFinite(time)) return code === "en" ? "Never" : "Hiç";
      const diff = Math.round((time - now) / 1000);
      const rtf = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });
      const abs = Math.abs(diff);
      if (abs < 60) return rtf.format(diff, "second");
      if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
      if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
      if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
      return dateTime(value, { day: "numeric", month: "short", year: "numeric" });
    },
    upper: (value) => String(value ?? "").toLocaleUpperCase(tag),
    lower: (value) => String(value ?? "").toLocaleLowerCase(tag),
  };
  cache.set(code, f);
  return f;
}
