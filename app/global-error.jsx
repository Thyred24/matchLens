"use client";

import { LOCALE_COOKIE, normalizeLocale } from "@/lib/i18n/config.mjs";
import { translate } from "@/lib/i18n/index.mjs";

// Rendered outside the root layout (no providers), so the language is read from the cookie directly.
const cookieLocale = () => normalizeLocale(typeof document === "undefined" ? "" : (document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`)) || [])[1]);

export default function GlobalError({ reset }) {
  const locale = cookieLocale();
  const t = (key) => translate(locale, key);
  return (
    <html lang={locale}>
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f3f5f1", color: "#0b1b2b", fontFamily: "Inter, Segoe UI, system-ui, sans-serif" }}>
        <div style={{ maxWidth: 460, padding: 28, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: "0 0 10px" }}>{t("ui.globalErrorTitle")}</h1>
          <p style={{ color: "#43556b", margin: "0 0 20px" }}>{t("ui.globalErrorText")}</p>
          <button type="button" onClick={() => reset()} style={{ minHeight: 42, padding: "0 18px", border: 0, borderRadius: 999, background: "#0b1b2b", color: "#fff", fontWeight: 700, cursor: "pointer" }}>{t("common.retry")}</button>
        </div>
      </body>
    </html>
  );
}
