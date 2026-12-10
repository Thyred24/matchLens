"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, LOCALE_NAMES, LOCALES, localizePath, normalizeLocale, stripLocalePrefix } from "@/lib/i18n/config.mjs";
import { createI18n } from "@/lib/i18n/index.mjs";
import { richText } from "@/lib/i18n/rich.mjs";

const I18nContext = createContext(null);

function build(locale, setLocale) {
  const base = createI18n(locale);
  return { ...base, rich: (key, tags, vars) => richText(base.t(key, vars), tags), setLocale };
}

/** Saves the choice for later visits: a first-party cookie (read by the server) plus localStorage as a backup. */
function persist(code) {
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCALE_COOKIE}=${code}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  try { window.localStorage.setItem(LOCALE_COOKIE, code); } catch { /* storage may be blocked */ }
}

/** Moves to the same page in the chosen language: /matches ⇄ /en/matches (query and hash are kept). */
function goToLocale(router, code) {
  const { pathname, search, hash } = window.location;
  const target = localizePath(pathname, code);
  // A full page load: the in-app router may have cached the earlier /x → /en/x redirect, and the page title
  // and every server-rendered part must switch language together.
  if (target !== pathname) window.location.assign(`${target}${search}${hash}`);
  else router.refresh();
}

/** The current page path without the /en prefix, for comparing with app routes. */
export function useAppPath() {
  return stripLocalePrefix(usePathname() || "/");
}

export function I18nProvider({ locale, children }) {
  const router = useRouter();
  const [current, setCurrent] = useState(() => normalizeLocale(locale));
  useEffect(() => { setCurrent(normalizeLocale(locale)); }, [locale]);
  useEffect(() => {
    // A cookie cleared by the browser is restored from localStorage so the choice survives.
    try {
      const saved = window.localStorage.getItem(LOCALE_COOKIE);
      if (saved && !document.cookie.includes(`${LOCALE_COOKIE}=`) && normalizeLocale(saved) !== current) {
        persist(normalizeLocale(saved));
        goToLocale(router, normalizeLocale(saved));
      }
    } catch { /* ignore */ }
    // Runs once on mount.
  }, []);
  useEffect(() => { document.documentElement.lang = current; }, [current]);
  const value = useMemo(() => build(current, (next) => {
    const code = normalizeLocale(next);
    persist(code);
    setCurrent(code);
    goToLocale(router, code); // the address changes too; server-rendered parts follow the new language
  }), [current, router]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

const fallback = build("tr", () => {});
/** Translation helpers for the active language: t, rich, fmt, market, status, message, price, locale, setLocale. */
export function useI18n() {
  return useContext(I18nContext) || fallback;
}

/** Inline translated text, usable inside server components. */
export function T({ k, vars }) {
  return useI18n().t(k, vars);
}

/** Two-option language switch (TR / EN). Native buttons, so it works with keyboard and screen readers. */
export function LanguageSwitcher({ className = "", tone = "light" }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className={`lang-switch lang-switch--${tone} ${className}`} role="group" aria-label={t("common.language")}>
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          className="lang-switch__btn"
          aria-pressed={locale === code}
          lang={code}
          title={LOCALE_NAMES[code]}
          aria-label={LOCALE_NAMES[code]}
          onClick={() => { if (locale !== code) setLocale(code); }}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
