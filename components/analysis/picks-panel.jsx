"use client";

// Premium: save MatchLens' main pick / hard alternative and an own forecast for this match.
// Kept apart from MatchLens' forecasts and performance; the server enforces the plan and the kickoff lock.
import NextLink from "next/link";
import { useCallback, useEffect, useState } from "react";
import { OWN_BTTS, OWN_RESULT, OWN_TOTALS, buildOwnMarket, readableMarket } from "@/lib/plans.mjs";
import { PremiumGate, useMembership } from "@/components/membership";
import { Icon } from "@/components/ui/icons";
import { useI18n } from "@/components/i18n";

// [badge class, catalog key in the picks namespace]
export const STATUS = {
  won: ["badge--success", "won"],
  lost: ["badge--danger", "lost"],
  pending: ["badge--neutral", "pending"],
  void: ["badge--warning", "void"],
};
export const PickStatus = ({ status }) => { const { t } = useI18n(); const [cls, key] = STATUS[status] || STATUS.pending; return <span className={`badge ${cls} badge--dot`}>{t(`picks.${key}`)}</span>; };

export function PicksPanel({ match, forecast }) {
  const ms = useMembership();
  const { t, fmt, market, message } = useI18n();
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
      <PremiumGate title={t("picks.gateTitle")}>
        {t("picks.gateText")}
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
    if (!response?.ok) { setError(payload.error ? message(payload.error) : t("picks.saveFailed")); await load(); return; }
    await load();
  };
  const remove = async (pick) => {
    setBusy(`del-${pick.id}`); setError("");
    const response = await fetch(`/api/picks/${encodeURIComponent(pick.id)}`, { method: "DELETE" }).catch(() => null);
    const payload = await response?.json().catch(() => ({})) || {};
    setBusy("");
    if (!response?.ok) setError(payload.error ? message(payload.error) : t("picks.deleteFailed"));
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
        <strong className="mypick__market">{saved ? market(saved.label, match) : pick ? market(readableMarket(pick.market, match), match) : t("picks.noPick")}</strong>
        <span className="mypick__meta">{saved ? t("picks.added", { date: fmt.dateTime(saved.createdAt) }) : pick ? t("picks.modelProb", { pct: fmt.percent0(pick.p || 0) }) : ""}</span>
        <div className="mypick__actions">
          {saved ? (
            <span className="subtle xs"><Icon name="check" /> {t("picks.inList")}</span>
          ) : (
            <button type="button" className="btn btn--sm btn--secondary" disabled={!open || !pick || busy === kind} onClick={() => save({ kind })}>{busy === kind ? <><span className="spinner" /> {t("picks.adding")}</> : <><Icon name="bookmark" /> {t("picks.addToMine")}</>}</button>
          )}
          {saved && saved.editable && saved.status === "pending" && <button type="button" className="btn btn--ghost btn--sm" disabled={busy === `del-${saved.id}`} onClick={() => remove(saved)}><Icon name="trash" /> {t("picks.remove")}</button>}
        </div>
      </div>
    );
  };

  const mine = byKind.own;
  return (
    <section className="card card--pad-lg reveal" aria-labelledby="mypicks-title">
      <div className="section-head">
        <div style={{ minWidth: 0 }}>
          <span className="eyebrow">{t("picks.eyebrow")}</span>
          <h2 id="mypicks-title" className="section-title">{t("picks.title")}</h2>
          <p>{t("picks.text")}</p>
        </div>
        <NextLink href="/predictions" className="btn btn--sm">{t("picks.myPredictions")} <Icon name="arrowRight" /></NextLink>
      </div>

      {state.loading ? <div className="skeleton" style={{ height: 160, borderRadius: "var(--r-lg)" }} /> : (
        <>
          {!open && <div className="closed-note"><Icon name="lock" /> {state.window?.reason ? message(state.window.reason) : t("picks.closed")}</div>}
          {error && <p className="text-red small" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
          <div className="mypicks-grid">
            <ModelPick kind="main" title={t("picks.mainTitle")} pick={forecast?.main} />
            <ModelPick kind="risk" title={t("picks.riskTitle")} pick={forecast?.risk} />
          </div>
          <p className="subtle xs" style={{ marginTop: 10 }}>{t("picks.separate")}</p>

          <div className="own-pick">
            <div className="own-pick__head">
              <div>
                <span className="mypick__kind mypick__kind--own">{t("picks.ownTitle")}</span>
                {mine && <div className="row" style={{ "--gap": "8px", marginTop: 8 }}><strong>{market(mine.label, match)}</strong><PickStatus status={mine.status} /></div>}
                {mine && <span className="subtle xs">{t("picks.savedAt", { date: fmt.dateTime(mine.updatedAt || mine.createdAt) })}</span>}
              </div>
              {open && (
                <div className="seg" role="tablist" aria-label={t("picks.format")}>
                  <button type="button" role="tab" aria-selected={mode === "builder"} onClick={() => setMode("builder")}>{t("picks.choose")}</button>
                  <button type="button" role="tab" aria-selected={mode === "text"} onClick={() => setMode("text")}>{t("picks.write")}</button>
                </div>
              )}
            </div>
            {open ? (
              <>
                {mode === "builder" ? (
                  <div className="own-builder">
                    <div className="field">
                      <label>{t("picks.result")}</label>
                      <div className="seg seg--wrap">
                        <button type="button" aria-pressed={!own.result} onClick={() => setOwn({ ...own, result: "" })}>—</button>
                        {OWN_RESULT.map(([value]) => <button key={value} type="button" aria-pressed={own.result === value} onClick={() => setOwn({ ...own, result: value, score: "" })}>{market(readableMarket(value, match), match)}</button>)}
                      </div>
                    </div>
                    <div className="grid-3" style={{ "--gap": "10px" }}>
                      <div className="field"><label htmlFor="own-total">{t("picks.totalGoals")}</label><div className="select-wrap"><select id="own-total" className="select" value={own.total} onChange={(e) => setOwn({ ...own, total: e.target.value, score: "" })}><option value="">—</option>{OWN_TOTALS.map((x) => <option key={x} value={x}>{market(x)}</option>)}</select></div></div>
                      <div className="field"><label htmlFor="own-btts">{t("picks.btts")}</label><div className="select-wrap"><select id="own-btts" className="select" value={own.btts} onChange={(e) => setOwn({ ...own, btts: e.target.value, score: "" })}><option value="">—</option>{OWN_BTTS.map((x) => <option key={x} value={x}>{market(x)}</option>)}</select></div></div>
                      <div className="field"><label htmlFor="own-score">{t("picks.exactScore")}</label><input id="own-score" className="input" inputMode="numeric" placeholder="2-1" value={own.score} onChange={(e) => setOwn({ result: "", total: "", btts: "", score: e.target.value.replace(/[^\d-]/g, "").slice(0, 5) })} /></div>
                    </div>
                    <p className="subtle xs">{t("picks.combined")}</p>
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="own-text">{t("picks.yourPick")}</label>
                    <input id="own-text" className="input" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("picks.textPlaceholder")} />
                    <span className="field__hint">{t("picks.freeTextHint")}</span>
                  </div>
                )}
                <div className="field" style={{ marginTop: 12 }}>
                  <label htmlFor="own-note">{t("picks.note")}</label>
                  <textarea id="own-note" className="textarea" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("picks.notePlaceholder")} />
                </div>
                <div className="row row--between row--wrap" style={{ marginTop: 12 }}>
                  <span className="subtle xs">{ownMarket ? <>{t("picks.willSave")} <b>{mode === "text" ? ownMarket : market(readableMarket(ownMarket, match), match)}</b></> : t("picks.chooseOrWrite")}</span>
                  <div className="row" style={{ "--gap": "8px" }}>
                    {mine?.editable && <button type="button" className="btn btn--ghost btn--sm" disabled={busy === `del-${mine.id}`} onClick={() => remove(mine)}><Icon name="trash" /> {t("common.delete")}</button>}
                    <button type="button" className="btn btn--primary btn--sm" disabled={!ownMarket || busy === "own"} onClick={() => save({ kind: "own", own: mode === "builder" ? own : undefined, text: mode === "text" ? text : undefined, note })}>{busy === "own" ? <><span className="spinner" /> {t("common.saving")}</> : mine ? t("picks.update") : t("picks.saveOwn")}</button>
                  </div>
                </div>
              </>
            ) : (
              mine?.note ? <p className="own-pick__note"><Icon name="message" /> {mine.note}</p> : !mine ? <p className="subtle small">{t("picks.noOwn")}</p> : null
            )}
            {open && mine?.note && <p className="own-pick__note"><Icon name="message" /> {t("picks.savedNote", { note: mine.note })}</p>}
          </div>
        </>
      )}
    </section>
  );
}
