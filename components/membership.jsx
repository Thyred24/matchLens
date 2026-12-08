"use client";

// Client view of the signed-in user's plan. The server decides (every API re-checks); this only draws the UI.
import NextLink from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { FREE_COMPETITION, FREE_DAILY_UNLOCKS, canViewAnalysis, istanbulDay, membershipOf, unlockEligible } from "@/lib/plans.mjs";
import { Icon } from "@/components/ui/icons";
import { useI18n } from "@/components/i18n";
import "./pricing.css";

const MembershipContext = createContext(null);

export function MembershipProvider({ user, children }) {
  const [state, setState] = useState(() => ({
    user,
    membership: user?.membership || membershipOf(user),
    unlockedIds: [],
    remaining: null,
    dailyLimit: FREE_DAILY_UNLOCKS,
    today: istanbulDay(),
    openRequest: null,
    favoriteTeam: user?.favoriteTeam || null,
    notifyMatchDay: user?.notifyMatchDay ?? true,
    followTeams: user?.followTeams || [],
    followLeagues: user?.followLeagues || [],
    loaded: false,
  }));

  const refresh = useCallback(async () => {
    const response = await fetch("/api/me", { cache: "no-store" }).catch(() => null);
    if (!response?.ok) { setState((s) => ({ ...s, loaded: true })); return; }
    const payload = await response.json().catch(() => null);
    if (!payload) return;
    setState((s) => ({ ...s, ...payload, loaded: true }));
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const unlock = useCallback(async (matchId) => {
    const response = await fetch("/api/unlocks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId }) }).catch(() => null);
    const payload = await response?.json().catch(() => ({})) || {};
    if (!response?.ok) return { ok: false, error: payload.error || null, fallback: "pricing.unlockFailed" };
    await refresh();
    return { ok: true, ...payload };
  }, [refresh]);

  const savePreferences = useCallback(async (patch) => {
    const response = await fetch("/api/me/preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).catch(() => null);
    const payload = await response?.json().catch(() => ({})) || {};
    if (!response?.ok) return { ok: false, error: payload.error || null, fallback: "pricing.prefsFailed" };
    await refresh();
    return { ok: true };
  }, [refresh]);

  const value = useMemo(() => {
    const unlocked = new Set(state.unlockedIds.map(String));
    return {
      ...state,
      isPremium: Boolean(state.membership?.isPremium),
      unlocked,
      canView: (match) => canViewAnalysis(state.membership, match, unlocked),
      canSeeCompetition: (competition) => Boolean(state.membership?.isPremium) || competition === FREE_COMPETITION,
      canUnlock: (match) => !state.membership?.isPremium && !unlocked.has(String(match?.id)) && unlockEligible(match).ok && (state.remaining ?? FREE_DAILY_UNLOCKS) > 0,
      unlock,
      refresh,
      savePreferences,
    };
  }, [state, unlock, refresh, savePreferences]);

  return <MembershipContext.Provider value={value}>{children}</MembershipContext.Provider>;
}

export function useMembership() {
  const value = useContext(MembershipContext);
  if (!value) throw new Error("useMembership must be used inside MembershipProvider");
  return value;
}

/** Membership badge chip. */
export function PlanBadge({ membership, size = "md" }) {
  const { t } = useI18n();
  if (!membership) return null;
  const cls = membership.badge === "Yönetici" ? "plan-badge--admin" : membership.badge === "Premium" ? "plan-badge--premium" : "plan-badge--free";
  return (
    <span className={`plan-badge ${cls} plan-badge--${size}`}>
      {membership.badge === "Premium" && <Icon name="sparkles" />}
      {membership.badge === "Yönetici" && <Icon name="shield" />}
      {membership.badge === "Yönetici" ? t("pricing.badgeAdmin") : membership.badge === "Premium" ? t("pricing.badgePremium") : t("pricing.badgeMember")}
      {membership.trial && <em>{t("pricing.trialTag")}</em>}
    </span>
  );
}

export function ExtraBadges({ badges }) {
  const { message } = useI18n();
  if (!badges?.length) return null;
  return <>{badges.map((b) => <span key={b} className="honor-badge"><Icon name="award" />{message(b)}</span>)}</>;
}

/** Inline upsell used where a Premium feature is locked. */
export function PremiumGate({ title, children, compact = false, feature }) {
  const { t, price } = useI18n();
  return (
    <div className={`premium-gate${compact ? " premium-gate--compact" : ""}`}>
      <span className="premium-gate__icon" aria-hidden="true"><Icon name="lock" /></span>
      <div className="premium-gate__body">
        <strong>{title || t("pricing.gateTitle")}</strong>
        <p>{children || t("pricing.gateText", { feature: feature || t("pricing.gateDefaultFeature") })}</p>
      </div>
      <NextLink href="/premium" className="btn btn--primary btn--sm"><Icon name="sparkles" /> {t("pricing.gateButton", { price: t("pricing.perMonthShort", { price: price.label }) })}</NextLink>
    </div>
  );
}

/** Lock panel for a match analysis the free user has not opened. */
export function UnlockPanel({ match, compact = false }) {
  const m = useMembership();
  const { t, message } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const eligible = unlockEligible(match);
  const remaining = m.remaining ?? FREE_DAILY_UNLOCKS;
  const doUnlock = async () => {
    setBusy(true); setError("");
    const result = await m.unlock(match.id);
    setBusy(false);
    if (!result.ok) setError(result.error ? message(result.error) : t(result.fallback));
  };
  return (
    <div className={`unlock-panel${compact ? " unlock-panel--compact" : ""}`}>
      <span className="unlock-panel__icon" aria-hidden="true"><Icon name="lock" /></span>
      <div className="unlock-panel__body">
        <strong>{eligible.ok ? t("pricing.lockedTitle") : match?.competition === FREE_COMPETITION ? t("pricing.notToday") : t("pricing.leaguePremium", { league: match?.competition || t("pricing.thisLeague") })}</strong>
        <p>
          {eligible.ok
            ? t("pricing.unlockText", { league: FREE_COMPETITION, limit: m.dailyLimit, remaining })
            : message(eligible.reason)}
        </p>
        {error && <p className="text-red xs">{error}</p>}
      </div>
      <div className="unlock-panel__actions">
        {eligible.ok && remaining > 0 && <button type="button" className="btn btn--secondary btn--sm" disabled={busy} onClick={doUnlock}>{busy ? <><span className="spinner" /> {t("pricing.unlocking")}</> : <><Icon name="key" /> {t("pricing.unlockButton", { n: remaining })}</>}</button>}
        <NextLink href="/premium" className="btn btn--primary btn--sm"><Icon name="sparkles" /> {t("nav.goPremium")}</NextLink>
      </div>
    </div>
  );
}
