// Language settings shared by server, client and tests. Turkish is the default; English is opt-in.
export const LOCALES = ["tr", "en"];
export const DEFAULT_LOCALE = "tr";
export const LOCALE_COOKIE = "ml_lang";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // one year
export const LOCALE_NAMES = { tr: "Türkçe", en: "English" };
export const INTL_LOCALE = { tr: "tr-TR", en: "en-US" };

/** Returns a supported locale code; anything unknown falls back to Turkish. */
export function normalizeLocale(value) {
  const code = String(value || "").trim().toLowerCase().slice(0, 2);
  return LOCALES.includes(code) ? code : DEFAULT_LOCALE;
}

export const intlLocale = (locale) => INTL_LOCALE[normalizeLocale(locale)];

// English pages live under /en (e.g. /en/matches); Turkish pages have no prefix. The proxy rewrites
// /en/... to the same page and marks the request as English, so every route exists once.
export const LOCALE_HEADER = "x-ml-locale";
export const PREFIXED_LOCALE = "en";

/** "/en/matches" → "/matches", "/en" → "/"; other paths are returned unchanged. */
export function stripLocalePrefix(path = "/") {
  const value = String(path || "/");
  if (value === `/${PREFIXED_LOCALE}`) return "/";
  return value.startsWith(`/${PREFIXED_LOCALE}/`) ? value.slice(PREFIXED_LOCALE.length + 1) : value;
}

/** Whether the path carries the English prefix. */
export const hasLocalePrefix = (path = "/") => String(path) === `/${PREFIXED_LOCALE}` || String(path).startsWith(`/${PREFIXED_LOCALE}/`);

/** The address of a page in the given language: "/matches" → "/en/matches" for English. */
export function localizePath(path = "/", locale = DEFAULT_LOCALE) {
  const bare = stripLocalePrefix(path);
  if (normalizeLocale(locale) !== PREFIXED_LOCALE) return bare;
  return bare === "/" ? `/${PREFIXED_LOCALE}` : `/${PREFIXED_LOCALE}${bare}`;
}
