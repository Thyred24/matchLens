"use client";

import NextLink from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { LanguageSwitcher, useI18n } from "@/components/i18n";
import { TRIAL_DAYS } from "@/lib/plans.mjs";

const sections = [["#onizleme", "navProduct"], ["#ozellikler", "navFeatures"], ["#nasil-calisir", "navHow"], ["#paketler", "navPlans"], ["#sss", "navFaq"]];

export function LandingHeader({ signedIn }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("scroll", onScroll); document.removeEventListener("keydown", onKey); };
  }, []);
  return (
    <header className="lh" data-scrolled={scrolled || open}>
      <div className="lh__inner">
        <NextLink href="/" className="lh__brand" aria-label={t("landing.homeLabel")}><img src="/matchlens-logo-dark.png" alt="MatchLens" width="120" height="40" /></NextLink>
        <nav className="lh__nav" aria-label={t("landing.navSections")}>
          {sections.map(([href, label]) => <a key={href} href={href}>{t(`landing.${label}`)}</a>)}
        </nav>
        <div className="lh__cta">
          <LanguageSwitcher className="lh__lang" />
          {signedIn ? (
            <NextLink href="/dashboard" className="btn btn--primary">{t("common.dashboard")} <Icon name="arrowRight" /></NextLink>
          ) : (
            <>
              <NextLink href="/login" className="btn">{t("landing.login")}</NextLink>
              <NextLink href="/register" className="btn btn--primary">{t("landing.tryPremium", { days: TRIAL_DAYS })}</NextLink>
            </>
          )}
        </div>
        <button type="button" className="btn btn--icon lh__toggle" aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")} aria-expanded={open} aria-controls="lp-mobile-menu" onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? "close" : "menu"} />
        </button>
      </div>
      {open && (
        <nav id="lp-mobile-menu" className="lh__mobile" aria-label={t("landing.navMobile")}>
          <LanguageSwitcher className="lh__mobile-lang" />
          {sections.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)}>{t(`landing.${label}`)}</a>)}
          {signedIn ? <NextLink href="/dashboard" className="btn btn--primary btn--block">{t("common.dashboard")}</NextLink> : <><NextLink href="/login" className="btn btn--block">{t("landing.login")}</NextLink><NextLink href="/register" className="btn btn--primary btn--block">{t("landing.startFree")}</NextLink></>}
        </nav>
      )}
    </header>
  );
}
