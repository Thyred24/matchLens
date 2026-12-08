"use client";

import NextLink from "next/link";
import { useState } from "react";
import { FREE_COMPETITION, FREE_DAILY_UNLOCKS, TRIAL_DAYS } from "@/lib/plans.mjs";
import { Icon } from "@/components/ui/icons";
import { useI18n } from "@/components/i18n";
import "./pricing.css";

/**
 * Two plan cards. `mode="landing"` links to registration; `mode="app"` shows the viewer's current plan and
 * lets them send a Premium request (no payment provider is connected yet; an administrator activates it).
 * The Premium price follows the interface language (lib/plans.mjs PREMIUM_PRICES); it is never converted.
 */
export function PricingCards({ mode = "landing", membership = null, openRequest = null, onRequested }) {
  const { t, fmt, price, message: localize } = useI18n();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const paid = membership?.tier === "premium" && !membership?.trial;
  const isAdmin = membership?.isAdmin;
  const vars = { n: FREE_DAILY_UNLOCKS, league: FREE_COMPETITION };

  const request = async () => {
    setBusy(true); setMessage("");
    // The server re-derives the price from the same language setting; the client sends no amount.
    const response = await fetch("/api/plan-request", { method: "POST" }).catch(() => null);
    const payload = await response?.json().catch(() => ({})) || {};
    setBusy(false);
    if (!response?.ok) { setMessage(payload.error ? localize(payload.error) : t("pricing.requestFailed")); return; }
    setMessage(payload.already ? t("pricing.requestAlready") : t("pricing.requestDone"));
    onRequested?.();
  };

  return (
    <div className="pricing">
      <article className="plan-card spot">
        <div className="plan-card__head">
          <span className="plan-card__name">{t("pricing.freeName")}</span>
          {mode === "app" && membership?.tier === "free" && <span className="badge badge--neutral">{t("pricing.currentPlan")}</span>}
        </div>
        <div className="plan-card__price"><strong>{t("pricing.freeAmount")}</strong><span>{t("pricing.forever")}</span></div>
        <p className="plan-card__lead">{t("pricing.freeLead", vars)}</p>
        <ul className="plan-card__list">
          {t("pricing.freeFeatures", vars).map((f) => <li key={f}><Icon name="check" />{f}</li>)}
        </ul>
        {mode === "landing" ? <NextLink href="/register?plan=free" className="btn btn--block">{t("pricing.startFree")}</NextLink> : <span className="plan-card__note">{t("pricing.freeNote")}</span>}
      </article>

      <article className="plan-card plan-card--premium spot">
        <div className="plan-card__glow" aria-hidden="true" />
        <div className="plan-card__head">
          <span className="plan-card__name"><Icon name="sparkles" /> Premium</span>
          {mode === "landing" ? <span className="badge badge--mint">{t("pricing.trialBadge", { days: TRIAL_DAYS })}</span> : (paid || isAdmin) ? <span className="badge badge--success badge--dot">{isAdmin ? t("pricing.adminAccess") : t("pricing.active")}</span> : membership?.trial ? <span className="badge badge--mint">{t("pricing.trialLeft", { days: membership.daysLeft })}</span> : null}
        </div>
        <div className="plan-card__price" data-currency={price.currency}><strong>{price.label}</strong><span>{t("pricing.monthSuffix")}</span></div>
        <p className="plan-card__lead">{t("pricing.premiumLead")}</p>
        <ul className="plan-card__list">
          {t("pricing.premiumFeatures").map((f) => <li key={f}><Icon name="check" />{f}</li>)}
        </ul>
        {mode === "landing" ? (
          <NextLink href="/register?plan=premium" className="btn btn--primary btn--block">{t("pricing.startPremium")} <Icon name="arrowRight" /></NextLink>
        ) : paid || isAdmin ? (
          <span className="plan-card__note">{membership?.expiresAt ? t("pricing.validUntil", { date: fmt.dateTime(membership.expiresAt, { day: "numeric", month: "long", year: "numeric" }) }) : t("pricing.unlimited")}</span>
        ) : openRequest ? (
          <span className="plan-card__note"><Icon name="clock" /> {t("pricing.requestPending", { date: fmt.dateTime(openRequest.createdAt, { day: "numeric", month: "short", year: "numeric" }) })}</span>
        ) : (
          <button type="button" className="btn btn--primary btn--block" disabled={busy} onClick={request}>{busy ? <><span className="spinner" /> {t("common.sending")}</> : <>{t("pricing.requestButton", { price: t("pricing.perMonthShort", { price: price.label }) })}</>}</button>
        )}
        {message && <p className="plan-card__msg" role="status">{message}</p>}
      </article>
    </div>
  );
}
