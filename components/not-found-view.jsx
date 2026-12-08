"use client";

import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";
import { useI18n } from "@/components/i18n";

export function NotFoundView() {
  const { t } = useI18n();
  return (
    <main id="main" className="container container--narrow" style={{ minHeight: "70vh", display: "grid", placeItems: "center", paddingBlock: 48 }}>
      <div className="card card--pad-lg reveal" style={{ width: "min(560px, 100%)", textAlign: "center" }}>
        <div className="stack" style={{ alignItems: "center" }}>
          <span className="empty__icon"><Icon name="pitch" /></span>
          <span className="eyebrow eyebrow--plain">{t("ui.notFoundEyebrow")}</span>
          <h1 className="h1">{t("ui.notFoundTitle")}</h1>
          <p className="muted">{t("ui.notFoundText")}</p>
          <div className="row row--wrap" style={{ justifyContent: "center", marginTop: 8 }}>
            <NextLink href="/" className="btn btn--ghost"><Icon name="home" /> {t("common.home")}</NextLink>
            <NextLink href="/dashboard" className="btn btn--primary">{t("common.dashboard")} <Icon name="arrowRight" /></NextLink>
          </div>
        </div>
      </div>
    </main>
  );
}
