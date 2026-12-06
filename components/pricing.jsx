"use client";

import NextLink from "next/link";
import { useState } from "react";
import { FREE_FEATURES, PREMIUM_FEATURES, PREMIUM_PRICE_TRY, TRIAL_DAYS } from "@/lib/plans.mjs";
import { Icon } from "@/components/ui/icons";
import "./pricing.css";

/**
 * Two plan cards. `mode="landing"` links to registration; `mode="app"` shows the viewer's current plan and
 * lets them send a Premium request (no payment provider is connected yet; an administrator activates it).
 */
export function PricingCards({ mode = "landing", membership = null, openRequest = null, onRequested }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const paid = membership?.tier === "premium" && !membership?.trial;
  const isAdmin = membership?.isAdmin;

  const request = async () => {
    setBusy(true); setMessage("");
    const response = await fetch("/api/plan-request", { method: "POST" }).catch(() => null);
    const payload = await response?.json().catch(() => ({})) || {};
    setBusy(false);
    if (!response?.ok) { setMessage(payload.error || "Talep gönderilemedi."); return; }
    setMessage(payload.already ? "Açık bir Premium talebin zaten var." : "Talebin alındı. Ödeme adımı tamamlanınca üyeliğin yönetici tarafından etkinleştirilir.");
    onRequested?.();
  };

  return (
    <div className="pricing">
      <article className="plan-card spot">
        <div className="plan-card__head">
          <span className="plan-card__name">Ücretsiz</span>
          {mode === "app" && membership?.tier === "free" && <span className="badge badge--neutral">Mevcut planın</span>}
        </div>
        <div className="plan-card__price"><strong>0 TL</strong><span>süresiz</span></div>
        <p className="plan-card__lead">MatchLens'i tanımak için temel değer: Elo sıralaması, günde 3 Süper Lig analizi ve şeffaf performans özeti.</p>
        <ul className="plan-card__list">
          {FREE_FEATURES.map((f) => <li key={f}><Icon name="check" />{f}</li>)}
        </ul>
        {mode === "landing" ? <NextLink href="/register?plan=free" className="btn btn--block">Ücretsiz başla</NextLink> : <span className="plan-card__note">Skor olasılık haritası, diğer ligler ve eski maç ayrıntıları kilitlidir.</span>}
      </article>

      <article className="plan-card plan-card--premium spot">
        <div className="plan-card__glow" aria-hidden="true" />
        <div className="plan-card__head">
          <span className="plan-card__name"><Icon name="sparkles" /> Premium</span>
          {mode === "landing" ? <span className="badge badge--mint">İlk {TRIAL_DAYS} gün ücretsiz</span> : (paid || isAdmin) ? <span className="badge badge--success badge--dot">{isAdmin ? "Yönetici · tüm erişim" : "Etkin"}</span> : membership?.trial ? <span className="badge badge--mint">Deneme · {membership.daysLeft} gün kaldı</span> : null}
        </div>
        <div className="plan-card__price"><strong>{PREMIUM_PRICE_TRY} TL</strong><span>/ ay</span></div>
        <p className="plan-card__lead">Daha çok analiz ve kolaylık: tüm ligler, skor olasılık analizi, takip listeleri, maç günü bildirimi ve kişisel tahmin takibi.</p>
        <ul className="plan-card__list">
          {PREMIUM_FEATURES.map((f) => <li key={f}><Icon name="check" />{f}</li>)}
        </ul>
        {mode === "landing" ? (
          <NextLink href="/register?plan=premium" className="btn btn--primary btn--block">Premium ile başla <Icon name="arrowRight" /></NextLink>
        ) : paid || isAdmin ? (
          <span className="plan-card__note">{membership?.expiresAt ? `Üyelik ${new Date(membership.expiresAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} tarihine kadar geçerli.` : "Süresiz erişim."}</span>
        ) : openRequest ? (
          <span className="plan-card__note"><Icon name="clock" /> Premium talebin alındı ({new Date(openRequest.createdAt).toLocaleDateString("tr-TR")}). Yönetici onayından sonra etkinleşir.</span>
        ) : (
          <button type="button" className="btn btn--primary btn--block" disabled={busy} onClick={request}>{busy ? <><span className="spinner" /> Gönderiliyor…</> : <>Premium'a geç · {PREMIUM_PRICE_TRY} TL/ay</>}</button>
        )}
        {message && <p className="plan-card__msg" role="status">{message}</p>}
      </article>
    </div>
  );
}
