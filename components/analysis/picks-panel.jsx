"use client";

// Premium: save MatchLens' main pick / hard alternative and an own forecast for this match.
// Kept apart from MatchLens' forecasts and performance; the server enforces the plan and the kickoff lock.
import NextLink from "next/link";
import { useCallback, useEffect, useState } from "react";
import { OWN_BTTS, OWN_RESULT, OWN_TOTALS, buildOwnMarket, readableMarket } from "@/lib/plans.mjs";
import { PremiumGate, useMembership } from "@/components/membership";
import { Icon } from "@/components/ui/icons";
import { formatDateTime } from "@/lib/ui-format";

export const STATUS = {
  won: ["badge--success", "Tuttu"],
  lost: ["badge--danger", "Tutmadı"],
  pending: ["badge--neutral", "Sonuç bekleniyor"],
  void: ["badge--warning", "Değerlendirilemedi"],
};
export const PickStatus = ({ status }) => { const [cls, label] = STATUS[status] || STATUS.pending; return <span className={`badge ${cls} badge--dot`}>{label}</span>; };

export function PicksPanel({ match, forecast }) {
  const ms = useMembership();
  const [state, setState] = useState({ loading: true, window: null, picks: [] });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [mode, setMode] = useState("builder");
  const [own, setOwn] = useState({ result: "", total: "", btts: "", score: "" });
  const [text, setText] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/picks?matchId=${encodeURIComponent(String(match.id))}`, { cache: "no-store" }).catch(() => null);
    const payload = response?.ok ? await response.json().catch(() => null) : null;
    setState({ loading: false, window: payload?.window || null, picks: payload?.picks || [] });
    const mine = payload?.picks?.find((p) => p.kind === "own");
    if (mine) { setNote(mine.note || ""); }
  }, [match.id]);
  useEffect(() => { if (ms.isPremium) load(); }, [ms.isPremium, load]);

  if (!ms.isPremium) {
    return (
      <PremiumGate title="Kişisel tahmin takibi Premium'da">
        MatchLens'in ana tahminini ve zor alternatifini kendi listene ekleyip sonuçlarını takip edebilir, kendi tahminini ve notunu kaydedebilirsin.
      </PremiumGate>
    );
  }

  const byKind = Object.fromEntries(state.picks.map((p) => [p.kind, p]));
  const open = Boolean(state.window?.open);
  const save = async (body) => {
    setBusy(body.kind); setError("");
    const response = await fetch("/api/picks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId: match.id, ...body }) }).catch(() => null);
    const payload = await response?.json().catch(() => ({})) || {};
    setBusy("");
    if (!response?.ok) { setError(payload.error || "Kayıt yapılamadı."); await load(); return; }
    await load();
  };
  const remove = async (pick) => {
    setBusy(`del-${pick.id}`); setError("");
    const response = await fetch(`/api/picks/${encodeURIComponent(pick.id)}`, { method: "DELETE" }).catch(() => null);
    const payload = await response?.json().catch(() => ({})) || {};
    setBusy("");
    if (!response?.ok) setError(payload.error || "Kayıt silinemedi.");
    await load();
  };
  const ownMarket = mode === "text" ? text.trim() : buildOwnMarket(own);

  const ModelPick = ({ kind, title, pick }) => {
    const saved = byKind[kind];
    return (
      <div className={`mypick${saved ? " is-saved" : ""}`}>
        <div className="mypick__head">
          <span className={`mypick__kind mypick__kind--${kind}`}>{title}</span>
          {saved && <PickStatus status={saved.status} />}
        </div>
        <strong className="mypick__market">{saved ? saved.label : pick ? readableMarket(pick.market, match) : "Tahmin üretilemedi"}</strong>
        <span className="mypick__meta">{saved ? `Eklendi · ${formatDateTime(saved.createdAt)}` : pick ? `Model olasılığı %${Math.round((pick.p || 0) * 100)}` : ""}</span>
        <div className="mypick__actions">
          {saved ? (
            <span className="subtle xs"><Icon name="check" /> Listende</span>
          ) : (
            <button type="button" className="btn btn--sm btn--secondary" disabled={!open || !pick || busy === kind} onClick={() => save({ kind })}>{busy === kind ? <><span className="spinner" /> Ekleniyor…</> : <><Icon name="bookmark" /> Tahminlerime ekle</>}</button>
          )}
          {saved && saved.editable && saved.status === "pending" && <button type="button" className="btn btn--ghost btn--sm" disabled={busy === `del-${saved.id}`} onClick={() => remove(saved)}><Icon name="trash" /> Kaldır</button>}
        </div>
      </div>
    );
  };

  const mine = byKind.own;
  return (
    <section className="card card--pad-lg reveal" aria-labelledby="mypicks-title">
      <div className="section-head">
        <div style={{ minWidth: 0 }}>
          <span className="eyebrow">Premium · Kişisel takip</span>
          <h2 id="mypicks-title" className="section-title">Tahminlerim</h2>
          <p>Seçimlerin MatchLens tahminlerinden ayrı saklanır ve sonuç geldiğinde otomatik değerlendirilir. Bu bir bahis ya da para takibi değildir.</p>
        </div>
        <NextLink href="/predictions" className="btn btn--sm">Kişisel Tahminlerim <Icon name="arrowRight" /></NextLink>
      </div>

      {state.loading ? <div className="skeleton" style={{ height: 160, borderRadius: 18 }} /> : (
        <>
          {!open && <div className="closed-note"><Icon name="lock" /> {state.window?.reason || "Bu maç için yeni tahmin kaydedilemez."}</div>}
          {error && <p className="text-red small" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
          <div className="mypicks-grid">
            <ModelPick kind="main" title="MatchLens · Ana tahmin" pick={forecast?.main} />
            <ModelPick kind="risk" title="MatchLens · Zor alternatif" pick={forecast?.risk} />
          </div>
          <p className="subtle xs" style={{ marginTop: 10 }}>Ana tahmin ve zor alternatif iki ayrı seçimdir; birlikte eklemek tek kupon anlamına gelmez, her biri kendi sonucuyla değerlendirilir.</p>

          <div className="own-pick">
            <div className="own-pick__head">
              <div>
                <span className="mypick__kind mypick__kind--own">Kendi tahminim</span>
                {mine && <div className="row" style={{ "--gap": "8px", marginTop: 8 }}><strong>{mine.label}</strong><PickStatus status={mine.status} /></div>}
                {mine && <span className="subtle xs">Kaydedildi · {formatDateTime(mine.updatedAt || mine.createdAt)}</span>}
              </div>
              {open && (
                <div className="seg" role="tablist" aria-label="Tahmin biçimi">
                  <button type="button" role="tab" aria-selected={mode === "builder"} onClick={() => setMode("builder")}>Seç</button>
                  <button type="button" role="tab" aria-selected={mode === "text"} onClick={() => setMode("text")}>Yaz</button>
                </div>
              )}
            </div>
            {open ? (
              <>
                {mode === "builder" ? (
                  <div className="own-builder">
                    <div className="field">
                      <label>Maç sonucu</label>
                      <div className="seg seg--wrap">
                        <button type="button" aria-pressed={!own.result} onClick={() => setOwn({ ...own, result: "" })}>—</button>
                        {OWN_RESULT.map(([value]) => <button key={value} type="button" aria-pressed={own.result === value} onClick={() => setOwn({ ...own, result: value, score: "" })}>{readableMarket(value, match)}</button>)}
                      </div>
                    </div>
                    <div className="grid-3" style={{ "--gap": "10px" }}>
                      <div className="field"><label htmlFor="own-total">Toplam gol</label><div className="select-wrap"><select id="own-total" className="select" value={own.total} onChange={(e) => setOwn({ ...own, total: e.target.value, score: "" })}><option value="">—</option>{OWN_TOTALS.map((t) => <option key={t}>{t}</option>)}</select></div></div>
                      <div className="field"><label htmlFor="own-btts">Karşılıklı gol</label><div className="select-wrap"><select id="own-btts" className="select" value={own.btts} onChange={(e) => setOwn({ ...own, btts: e.target.value, score: "" })}><option value="">—</option>{OWN_BTTS.map((t) => <option key={t}>{t}</option>)}</select></div></div>
                      <div className="field"><label htmlFor="own-score">veya kesin skor</label><input id="own-score" className="input" inputMode="numeric" placeholder="2-1" value={own.score} onChange={(e) => setOwn({ result: "", total: "", btts: "", score: e.target.value.replace(/[^\d-]/g, "").slice(0, 5) })} /></div>
                    </div>
                    <p className="subtle xs">Birden fazla koşul seçersen birleşik tahmin olur; tutması için hepsinin gerçekleşmesi gerekir.</p>
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="own-text">Tahminin</label>
                    <input id="own-text" className="input" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} placeholder="Örn. İlk yarıda gol olur" />
                    <span className="field__hint">Serbest metin tahminler kaydedilir ama otomatik puanlanamaz; başarı oranına dahil edilmez.</span>
                  </div>
                )}
                <div className="field" style={{ marginTop: 12 }}>
                  <label htmlFor="own-note">Not (isteğe bağlı · yalnızca sen görürsün)</label>
                  <textarea id="own-note" className="textarea" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Neden bu tahmini yaptın?" />
                </div>
                <div className="row row--between row--wrap" style={{ marginTop: 12 }}>
                  <span className="subtle xs">{ownMarket ? <>Kaydedilecek: <b>{mode === "text" ? ownMarket : readableMarket(ownMarket, match)}</b></> : "Bir seçim yap veya tahminini yaz."}</span>
                  <div className="row" style={{ "--gap": "8px" }}>
                    {mine?.editable && <button type="button" className="btn btn--ghost btn--sm" disabled={busy === `del-${mine.id}`} onClick={() => remove(mine)}><Icon name="trash" /> Sil</button>}
                    <button type="button" className="btn btn--primary btn--sm" disabled={!ownMarket || busy === "own"} onClick={() => save({ kind: "own", own: mode === "builder" ? own : undefined, text: mode === "text" ? text : undefined, note })}>{busy === "own" ? <><span className="spinner" /> Kaydediliyor…</> : mine ? "Tahmini güncelle" : "Tahmini kaydet"}</button>
                  </div>
                </div>
              </>
            ) : (
              mine?.note ? <p className="own-pick__note"><Icon name="message" /> {mine.note}</p> : !mine ? <p className="subtle small">Bu maç için kendi tahminin yok.</p> : null
            )}
            {open && mine?.note && <p className="own-pick__note"><Icon name="message" /> Kayıtlı not: {mine.note}</p>}
          </div>
        </>
      )}
    </section>
  );
}
