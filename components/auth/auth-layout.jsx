"use client";

import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";
import { LanguageSwitcher, useI18n } from "@/components/i18n";
import { TRIAL_DAYS } from "@/lib/plans.mjs";

const gradient = { g: (x) => <span className="gradient-text">{x}</span> };

/** Shared frame for sign-in screens. `variant="register"` swaps the aside copy for the sign-up pitch. */
export function AuthLayout({ children, variant }) {
  const { t, rich } = useI18n();
  const register = variant === "register";
  return (
    <div className="auth">
      <aside className="auth-aside" aria-label={t("auth.asideAbout")}>
        <NextLink href="/" className="brand"><img src="/matchlens-logo-light.png" alt="MatchLens" width="132" height="44" style={{ height: 40, width: "auto" }} /></NextLink>
        <div className="auth-aside__copy reveal">
          <span className="eyebrow">{register ? t("auth.registerEyebrow", { days: TRIAL_DAYS }) : "MatchLens"}</span>
          <h2 className="h-display" style={{ fontSize: "clamp(2rem, 3.4vw, 3rem)" }}>{rich(register ? "auth.registerTitle" : "auth.asideTitle", gradient)}</h2>
          <p>{register ? t("auth.registerText") : t("auth.asideText")}</p>
          <ul className="auth-points">
            {t("auth.asidePoints").map((point, i) => <li key={point}><Icon name={["trophy", "target", "chart"][i]} /> {point}</li>)}
          </ul>
        </div>
        <p className="subtle xs">{t("common.disclaimer")} {t("common.dataBy")} <a className="link" href="https://sportscore.com/" target="_blank" rel="noopener">SportScore</a></p>
      </aside>
      <main id="main" className="auth-main">
        <div className="auth-main__top">
          <NextLink href="/" className="link-quiet"><Icon name="arrowLeft" /> {t("common.home")}</NextLink>
          <div className="row" style={{ "--gap": "10px" }}>
            <LanguageSwitcher />
            <NextLink href="/" className="brand show-mobile" aria-label="MatchLens"><img src="/matchlens-logo-dark.png" alt="MatchLens" width="96" height="32" style={{ height: 28, width: "auto" }} /></NextLink>
          </div>
        </div>
        <div className="auth-main__body">{children}</div>
        <p className="auth-legal">{t("auth.legal")}</p>
      </main>
    </div>
  );
}

export function safeNext(value) {
  const next = String(value || "");
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !next.startsWith("/api") ? next : "/dashboard";
}
