// Central translation API. Every user-facing string lives in lib/i18n/messages/*.mjs as
// key: ["Türkçe", "English"] pairs; components ask for keys, never for raw text.
import { DEFAULT_LOCALE, normalizeLocale } from "./config.mjs";
import { makeFormatters } from "./format.mjs";
import { localizeMarket, localizeStatus } from "./markets.mjs";
import catalog from "./messages/index.mjs";
import serverMessages from "./messages/server.mjs";
import { premiumPriceFor, TRIAL_DAYS } from "../plans.mjs";
import { modelVars } from "../model-names.mjs";

const INDEX = { tr: 0, en: 1 };
const flat = { tr: Object.create(null), en: Object.create(null) };
for (const [ns, entries] of Object.entries(catalog)) {
  for (const [key, pair] of Object.entries(entries)) {
    flat.tr[`${ns}.${key}`] = pair[INDEX.tr];
    flat.en[`${ns}.${key}`] = pair[INDEX.en] ?? pair[INDEX.tr];
  }
}

const MODEL_VARS = { tr: modelVars("tr"), en: modelVars("en") };

// Model kodunun ürettiği ve model adını içeren mesajlar, her iki dilde de güncel adla gösterilir.
const MODEL_MESSAGES = new Map([["Yeni sistem için yeterli geçmiş maç bulunamadı.", "performance.noHistory"]]);

const byTurkish = new Map(serverMessages.map(([tr, en]) => [tr, en]));

export const messageKeys = () => Object.keys(flat.tr);

/** Replaces {name} and {n|one|other} placeholders. Unknown placeholders are left untouched. */
export function interpolate(text, vars) {
  if (Array.isArray(text)) return text.map((item) => interpolate(item, vars));
  if (!vars || typeof text !== "string") return text;
  // {n|match|matches} renders the number with a singular/plural noun (English); {name} is plain.
  return text
    .replace(/\{(\w+)\|([^|{}]+)\|([^{}]+)\}/g, (all, name, one, other) => (vars[name] === undefined || vars[name] === null ? all : `${vars[name]} ${Number(vars[name]) === 1 ? one : other}`))
    .replace(/\{(\w+)\}/g, (all, name) => (vars[name] === undefined || vars[name] === null ? all : String(vars[name])));
}

/** Looks a key up in the chosen language, then Turkish, then returns the key itself. */
export function translate(locale, key, vars) {
  const code = normalizeLocale(locale);
  const value = flat[code][key] ?? flat[DEFAULT_LOCALE][key];
  if (value === undefined) {
    if (process.env.NODE_ENV !== "production") console.warn(`[i18n] missing key: ${key}`);
    return key;
  }
  // Model adları ({mForm} vb.) lib/model-names.mjs'ten gelir; çağıran aynı adı verirse onunki geçerlidir.
  return interpolate(value, { ...MODEL_VARS[code], ...vars });
}

/** Translates a Turkish message produced by the server (API errors, status notes). */
export function localizeMessage(text, locale) {
  if (typeof text === "string" && MODEL_MESSAGES.has(text)) return translate(locale, MODEL_MESSAGES.get(text));
  if (normalizeLocale(locale) !== "en" || typeof text !== "string") return text;
  if (byTurkish.has(text)) return byTurkish.get(text);
  const daily = text.match(/^Bugünkü (\d+) analiz hakkını kullandın\./);
  if (daily) return `You have used today's ${daily[1]} analyses. They renew tomorrow, or you can upgrade to Premium.`;
  const http = text.match(/^İstek başarısız \(HTTP (\d+)\)\.$/);
  if (http) return `Request failed (HTTP ${http[1]}).`;
  const browserSaved = text.match(/^Tarayıcıya kaydedildi; Excel bağlantısı bekliyor\. (.*)$/);
  if (browserSaved) return `Saved in the browser; waiting for the Excel connection. ${localizeMessage(browserSaved[1], locale)}`;
  const late = text.match(/^Başlama saatinden (\d+) saatten fazla geçti; durum: (.*)\.$/);
  if (late) return `More than ${late[1]} hours since kickoff; status: ${localizeStatus(late[2], locale)}.`;
  const dup = text.match(/^Aynı gün aynı eşleşme için (\d+) kayıt var\.$/);
  if (dup) return `${dup[1]} records for the same fixture on the same day.`;
  const approved = text.match(/^Onaylandı \((.+)\)\.$/);
  if (approved) return `Approved (${approved[1]}).`;
  return text;
}

/** Premium price for the language: amount/currency from lib/plans.mjs, wording from the catalog. */
export function premiumPrice(locale) {
  const code = normalizeLocale(locale);
  const price = premiumPriceFor(code);
  const amount = new Intl.NumberFormat(code === "en" ? "en-US" : "tr-TR", { minimumFractionDigits: Number.isInteger(price.amount) ? 0 : 2, maximumFractionDigits: 2 }).format(price.amount);
  const label = translate(code, "pricing.amount", { amount });
  return { ...price, locale: code, label, perMonth: translate(code, "pricing.perMonth", { price: label }), trialDays: TRIAL_DAYS };
}

/** Everything a screen needs for one language. */
export function createI18n(locale) {
  const code = normalizeLocale(locale);
  const t = (key, vars) => translate(code, key, vars);
  return {
    locale: code,
    t,
    fmt: makeFormatters(code),
    market: (label, match) => localizeMarket(label, code, match),
    status: (value) => localizeStatus(value, code),
    message: (text) => localizeMessage(text, code),
    price: premiumPrice(code),
  };
}
