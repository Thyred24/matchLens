"use client";

import { useEffect } from "react";
import { Icon } from "@/components/ui/icons";
import { useI18n } from "@/components/i18n";

export default function Error({ error, reset }) {
  const { t } = useI18n();
  useEffect(() => {
    // Report the failure to the admin panel (only works for signed-in users; silently ignored otherwise).
    fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "error", message: String(error?.message || "Unknown error").slice(0, 1000), digest: error?.digest, page: window.location.pathname }),
    }).catch(() => {});
  }, [error]);

  return (
    <div className="container container--narrow" style={{ minHeight: "60vh", display: "grid", placeItems: "center", paddingBlock: 40 }}>
      <div className="card card--pad-lg reveal" style={{ width: "min(560px, 100%)", textAlign: "center" }}>
        <div className="stack" style={{ alignItems: "center" }}>
          <span className="empty__icon" style={{ color: "var(--amber)" }}><Icon name="alert" /></span>
          <h1 className="h2">{t("ui.errorTitle")}</h1>
          <p className="muted">{t("ui.errorText")}</p>
          {error?.digest && <span className="code">{t("ui.errorCode", { code: error.digest })}</span>}
          <div className="row row--wrap" style={{ justifyContent: "center", marginTop: 8 }}>
            <a href="/dashboard" className="btn btn--ghost">{t("common.dashboard")}</a>
            <button type="button" className="btn btn--primary" onClick={() => reset()}><Icon name="refresh" /> {t("common.retry")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
