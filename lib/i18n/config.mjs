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
