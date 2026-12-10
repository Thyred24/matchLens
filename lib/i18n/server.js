// Server-side language lookup. English pages are addressed as /en/... (the proxy marks those requests with
// a header); otherwise the ml_lang cookie decides, and with no cookie the site opens in Turkish.
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, LOCALE_HEADER, normalizeLocale } from "./config.mjs";
import { createI18n } from "./index.mjs";

export async function getLocale() {
  try {
    const fromAddress = (await headers()).get(LOCALE_HEADER);
    if (fromAddress) return normalizeLocale(fromAddress);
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
