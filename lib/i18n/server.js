// Server-side language lookup. The choice lives in the ml_lang cookie (set by the language switcher);
// with no cookie the site opens in Turkish. URLs stay the same in both languages.
import { cookies } from "next/headers";
import { LOCALE_COOKIE, normalizeLocale } from "./config.mjs";
import { createI18n } from "./index.mjs";

export async function getLocale() {
  try {
    const store = await cookies();
    return normalizeLocale(store.get(LOCALE_COOKIE)?.value);
  } catch {
    return normalizeLocale();
  }
}

/** Locale from an API request's cookie header (route handlers). */
export function localeFromRequest(request) {
  return normalizeLocale(request?.cookies?.get?.(LOCALE_COOKIE)?.value);
}

export async function getI18n() {
  return createI18n(await getLocale());
}

/** Page metadata title in the active language. */
export async function pageTitle(key) {
  const { t } = await getI18n();
  return { title: t(key) };
}
