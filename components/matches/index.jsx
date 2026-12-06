"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import NextLink from "next/link";
import {
  competitionNames,
  data,
  formatDate,
  getAllMatches,
  hasScore,
  isoDate,
  kickoffPassed,
  localDate,
  matchTime,
  ratingFor,
  ratingsBefore,
} from "@/lib/football";
import { useFootballStore } from "@/components/store";
import { forecastNewSystem } from "@/lib/model-comparison";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState, PageHead } from "@/components/ui";
import { ProbSplit } from "@/components/ui/viz";
import { PremiumGate, useMembership } from "@/components/membership";
import { FREE_COMPETITION } from "@/lib/plans.mjs";

// Kept from the previous screen for reference: quick Elo-only expected score (not used for picks).
function expectedScore(home, away) {
  const m = data.scoreModel || { intercept: 0, slope: 0.0025, meanTotal: 2.6 },
    d = m.intercept + m.slope * (home + 60 - away),
    t = m.meanTotal || 2.6,
    lh = Math.max(0.2, Math.min(4, (t + d) / 2)),
    la = Math.max(0.2, Math.min(4, (t - d) / 2));
  let best = { p: -1, score: "1–1" };
  const poi = (l, k) => (Math.exp(-l) * l ** k) / [1, ...Array.from({ length: k }, (_, i) => i + 1)].reduce((a, b) => a * b, 1);
  for (let h = 0; h <= 6; h++) for (let a = 0; a <= 6; a++) { const p = poi(lh, h) * poi(la, a); if (p > best.p) best = { p, score: `${h} – ${a}` }; }
  return best.score;
}
void expectedScore;

function FixtureDialog({ form, setForm, onClose, onSubmit }) {
  const firstRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (event) => { if (event.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="fixture-title" onSubmit={onSubmit} onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog__head">
          <div className="stack stack-xs">
            <span className="eyebrow">Maç takvimi</span>
            <h2 id="fixture-title" className="h2">Fikstür ekle</h2>
          </div>
          <button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={onClose} aria-label="Kapat"><Icon name="close" /></button>
        </div>
        <p className="muted small" style={{ marginBottom: 16 }}>Takım adını Elo listesindeki yazılışıyla seç. Puan yoksa uygulama analiz üretmez.</p>
        <div className="stack">
          <div className="grid-2" style={{ "--gap": "12px" }}>
            <div className="field">
              <label htmlFor="fx-date">Tarih</label>
              <input id="fx-date" ref={firstRef} className="input" type="date" min={data.asOf} required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="fx-competition">Turnuva</label>
              <div className="select-wrap">
                <select id="fx-competition" className="select" required value={form.competition} onChange={(e) => setForm({ ...form, competition: e.target.value })}>
                  {competitionNames.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
            </div>
          </div>
          <div className="grid-2" style={{ "--gap": "12px" }}>
            <div className="field">
              <label htmlFor="fx-home">Ev sahibi</label>
              <input id="fx-home" className="input" list="next-team-options" required value={form.home} onChange={(e) => setForm({ ...form, home: e.target.value })} placeholder="Takım adı" />
            </div>
            <div className="field">
              <label htmlFor="fx-away">Deplasman</label>
              <input id="fx-away" className="input" list="next-team-options" required value={form.away} onChange={(e) => setForm({ ...form, away: e.target.value })} placeholder="Takım adı" />
            </div>
          </div>
          <datalist id="next-team-options">{data.ratings.map((r) => <option key={r.team} value={r.team} />)}</datalist>
          <div className="grid-2" style={{ "--gap": "12px" }}>
            <div className="field">
              <label htmlFor="fx-time">Başlama saati (İstanbul)</label>
              <input id="fx-time" className="input" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="fx-stage">Hafta / aşama</label>
              <input id="fx-stage" className="input" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} placeholder="Örn. 10. Hafta" />
            </div>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Vazgeç</button>
          <button type="submit" className="btn btn--primary"><Icon name="check" /> Maçı kaydet</button>
        </div>
      </form>
    </div>
  );
}

export default function MatchesPage() {
  const { fixtures, results, forecasts, write, saveMessage, setSaveMessage, hydrated } = useFootballStore();
  const ms = useMembership();
  const canEditFixtures = Boolean(ms.membership?.isAdmin);
  const [unlocking, setUnlocking] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const unlockRow = async (e, match) => {
    e.preventDefault(); e.stopPropagation();
    setUnlocking(String(match.id)); setUnlockError("");
    const result = await ms.unlock(match.id);
    setUnlocking("");
    if (!result.ok) setUnlockError(result.error);
  };
  const [date, setDate] = useState(localDate()),
    [competition, setCompetition] = useState("all"),
    [dialog, setDialog] = useState(false),
    [form, setForm] = useState({ date: localDate(), competition: competitionNames[0] || "", home: "", away: "", time: "20:00", stage: "" });
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("competition");
    if (value && competitionNames.includes(value)) setCompetition(value);
  }, []);
  const all = useMemo(() => getAllMatches(fixtures, results), [fixtures, results]);
  const visible = all
    .filter((m) => isoDate(m) === date && (competition === "all" || m.competition === competition) && ms.canSeeCompetition(m.competition))
    .sort((a, b) => String(matchTime(a) || "").localeCompare(String(matchTime(b) || "")) || String(a.competition || "").localeCompare(String(b.competition || ""), "tr"));
  const rmap = ratingsBefore(date, results),
    resultMap = new Map(results.map((r) => [String(r.matchId), r]));
  const eligible = (m) => m.kind === "seed" || m.kind === "custom" || m.status === "Skor teyidi bekleniyor";
  const pending = visible.filter((m) => eligible(m) && !resultMap.has(String(m.id))),
    ready = pending.filter((m) => ratingFor(m.home, rmap) && ratingFor(m.away, rmap)).length;
  const shift = (delta) => {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + delta);
    setDate(localDate(d));
  };
  const submitFixture = (e) => {
    e.preventDefault();
    if (!hydrated) { setSaveMessage("Kayıtlar yükleniyor; birkaç saniye sonra tekrar dene."); return; }
    const home = form.home.trim(), away = form.away.trim();
    if (!home || !away || home.toLocaleLowerCase("tr") === away.toLocaleLowerCase("tr")) { setSaveMessage("Ev sahibi ve deplasman için farklı iki takım adı gir."); return; }
    const row = { id: `manual-${Date.now()}`, ...form, home, away, status: "Planlandı", source: "Kullanıcı girişi" };
    const persisted = write("futbol-elo-fixtures-v1", [...fixtures, row]);
    setDate(form.date);
    setCompetition("all");
    setDialog(false);
    setForm({ ...form, date: form.date, home: "", away: "", stage: "" });
    if (persisted) setSaveMessage("Fikstür kaydedildi.");
  };
  const removeFixture = (e, id) => {
    e.preventDefault();
    e.stopPropagation();
    write("futbol-elo-fixtures-v1", fixtures.filter((x) => String(x.id) !== String(id)));
  };
  const openDialog = () => { setForm((f) => ({ ...f, date })); setDialog(true); };
  const isToday = date === localDate();

  // Display-only helpers: 7-day strip around the selected day and per-competition counts for that day.
  const dayCounts = useMemo(() => {
    const map = new Map();
    for (const m of all) { const d = isoDate(m); map.set(d, (map.get(d) || 0) + 1); }
    return map;
  }, [all]);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + i - 3); return localDate(d); });
  const dayAll = all.filter((m) => isoDate(m) === date);
  const compCounts = new Map();
  for (const m of dayAll) compCounts.set(m.competition, (compCounts.get(m.competition) || 0) + 1);
  const hiddenCount = dayAll.filter((m) => !ms.canSeeCompetition(m.competition)).length;
  const finishedCount = visible.filter((m) => resultMap.has(String(m.id)) || hasScore(m)).length;
  const groups = [];
  for (const m of visible) {
    const key = m.competition || "Diğer";
    let g = groups.find((x) => x.name === key);
    if (!g) { g = { name: key, rows: [] }; groups.push(g); }
    g.rows.push(m);
  }
  let rowIndex = -1;

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow="Günlük maç takibi"
        title={isToday ? "Bugünkü" : formatDate(date, { day: "numeric", month: "long" })}
        accent="maçlar"
        description="Maç önü tahminleri seçilen yeni model üretir. Skorlar veritabanına geldikten sonra açık uygulamada en geç 5 dakika içinde yenilenir."
        actions={canEditFixtures ? <button type="button" className="btn btn--primary" disabled={!hydrated} onClick={openDialog}><Icon name="plus" /> Fikstür ekle</button> : !ms.isPremium ? <span className="badge badge--warning badge--dot">Ücretsiz plan · bugün {ms.remaining ?? ms.dailyLimit}/{ms.dailyLimit} analiz hakkı</span> : null}
        loading={!hydrated}
        stats={hydrated ? [
          { label: "Maç", value: visible.length, icon: "calendar", hint: formatDate(date) },
          { label: "Analiz hazır", value: ready, icon: "checkCircle", tone: "brand", hint: "Elo puanı olan, sonucu beklenen" },
          { label: "Sonuçlanan", value: finishedCount, icon: "target", tone: "green", hint: "Skoru eşitlenen maçlar" },
          { label: "Elo eksik", value: pending.length - ready, icon: "alert", tone: pending.length - ready ? "amber" : undefined, hint: "Takım adı Elo listesiyle eşleşmedi" },
        ] : null}
      />

      <div className="stack stack-sm reveal" style={{ "--i": 2 }}>
        <div className="day-strip">
          <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Önceki gün"><Icon name="chevronLeft" /></button>
          <div className="day-strip__days" role="group" aria-label="Gün seç">
            {days.map((d) => {
              const count = dayCounts.get(d) || 0;
              return (
                <button key={d} type="button" className={`day-pill${d === localDate() ? " is-today" : ""}`} aria-pressed={d === date} onClick={() => setDate(d)} aria-label={`${formatDate(d)} · ${count} maç`}>
                  <small>{d === localDate() ? "Bugün" : formatDate(d, { weekday: "short" })}</small>
                  <strong>{formatDate(d, { day: "numeric" })}</strong>
                  <span className={count ? "has" : undefined}>{hydrated ? count : "–"}</span>
                </button>
              );
            })}
          </div>
          <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Sonraki gün"><Icon name="chevronRight" /></button>
          <div className="day-strip__tools">
            <input type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Tarih seç" />
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDate(localDate())} disabled={isToday}>Bugün</button>
          </div>
        </div>
        <div className="chip-row" role="group" aria-label="Turnuva filtresi">
          <button type="button" className="chip" aria-pressed={competition === "all"} onClick={() => setCompetition("all")}>{ms.isPremium ? "Tüm turnuvalar" : "Erişilebilir maçlar"} <em>{dayAll.length - hiddenCount}</em></button>
          {competitionNames.map((x) => ms.canSeeCompetition(x) ? (
            <button key={x} type="button" className="chip" aria-pressed={competition === x} onClick={() => setCompetition(competition === x ? "all" : x)} disabled={!compCounts.get(x) && competition !== x}>{x} <em>{compCounts.get(x) || 0}</em></button>
          ) : (
            <NextLink key={x} href="/premium" className="chip chip--locked" title="Premium'a özel"><Icon name="lock" />{x} <em>{compCounts.get(x) || 0}</em></NextLink>
          ))}
        </div>
      </div>

      {!ms.isPremium && hiddenCount > 0 && <PremiumGate compact title={`Bu tarihte ${hiddenCount} maç daha var`}>Ücretsiz planda yalnızca {FREE_COMPETITION} maçları listelenir. Diğer ligler ve sınırsız analiz Premium'da.</PremiumGate>}
      {unlockError && <Alert tone="warning">{unlockError}</Alert>}
      {saveMessage && <Alert tone={/kaydedildi|saklandı/i.test(saveMessage) ? "success" : "warning"}>{saveMessage}</Alert>}

      {!hydrated ? (
        <div className="match-list" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 104, borderRadius: 22 }} />)}</div>
      ) : visible.length ? (
        <div className="stack stack-lg">
          {groups.map((group) => (
            <section key={group.name} className="comp-group" aria-label={group.name}>
              <div className="comp-group__head"><span className="comp-group__dot" aria-hidden="true" /><h2>{group.name}</h2><span>{group.rows.length} maç</span></div>
              <div className="match-list">
                {group.rows.map((m) => {
                  rowIndex += 1;
                  const saved = resultMap.get(String(m.id)),
                    home = ratingFor(m.home, rmap),
                    away = ratingFor(m.away, rmap),
                    needsScore = eligible(m),
                    canAnalyze = needsScore && !saved && home && away,
                    done = saved || m.status === "Tamamlandı",
                    passed = needsScore && !saved && kickoffPassed(m),
                    hasFinal = Boolean(saved) || hasScore(m),
                    statusColor = hasFinal ? "var(--green)" : canAnalyze ? "var(--mint)" : needsScore ? "var(--amber)" : "var(--text-3)",
                    savedPrediction = forecasts.find((record) => String(record.matchId) === String(m.id)),
                    viewable = ms.canView(m),
                    learned = canAnalyze && viewable ? savedPrediction?.comparison?.learned || forecastNewSystem(m, results, home.elo, away.elo) : null;
                  const badge = hasFinal ? ["badge--success", saved ? "Sonuç eşitlendi" : "Tamamlandı"] : done ? ["badge--neutral", "Tamamlandı"] : passed ? ["badge--warning", "Sonuç kaynağı bekleniyor"] : canAnalyze ? ["badge--mint badge--dot", "Analiz hazır"] : ["badge--warning", "Elo puanı eksik"];
                  const href = `/analysis?id=${encodeURIComponent(String(m.id))}`;
                  const scoreText = saved ? `${saved.homeGoals} – ${saved.awayGoals}` : hasScore(m) ? `${m.homeGoals} – ${m.awayGoals}` : null;
                  return (
                    <article key={m.id} className="card match-row reveal" style={{ "--status": statusColor, "--i": Math.min(rowIndex, 8) }}>
                      <div className="match-row__time">
                        <strong className={scoreText ? "is-score" : undefined}>{scoreText || matchTime(m) || "—"}</strong>
                        <span>{scoreText ? "Maç sonucu" : m.kind === "seed" || m.kind === "custom" ? "İstanbul saati" : formatDate(isoDate(m), { day: "numeric", month: "short" })}</span>
                        {m.stage && <span className="truncate">{m.stage}</span>}
                      </div>
                      <NextLink href={href} className="match-row__teams" aria-label={`${m.home} – ${m.away} analizi`}>
                        <div className="match-row__team">
                          <TeamCrest name={m.home} size={42} appearance="tile" />
                          <div style={{ minWidth: 0 }}><strong className="clamp-2">{m.home}</strong><span>{home ? Math.round(home.elo) : "—"} Elo</span></div>
                        </div>
                        <div className="match-row__mid">{learned?.probs ? <ProbSplit probs={learned.probs} compact /> : !viewable && canAnalyze ? <span className="match-row__lock"><Icon name="lock" /> Kilitli</span> : <span className="match-row__vs">VS</span>}</div>
                        <div className="match-row__team match-row__team--away">
                          <TeamCrest name={m.away} size={42} appearance="tile" />
                          <div style={{ minWidth: 0 }}><strong className="clamp-2">{m.away}</strong><span>{away ? Math.round(away.elo) : "—"} Elo</span></div>
                        </div>
                      </NextLink>
                      <div className="match-row__info">
                        {canAnalyze && learned?.main ? (
                          <div className="pick-chip"><small>Tahmin</small><b className="truncate">{learned.main.market}</b><strong>%{Math.round((learned.main.p || 0) * 100)}</strong></div>
                        ) : null}
                        {canAnalyze && viewable && <p className="match-row__alt">Zor alternatif: <b>{learned?.risk?.market || "—"}</b></p>}
                        {canAnalyze && !viewable && (
                          <div className="locked-pick">
                            <span><Icon name="lock" /> Tahmin kilitli</span>
                            {ms.canUnlock(m) ? <button type="button" className="btn btn--secondary btn--sm" disabled={unlocking === String(m.id)} onClick={(e) => unlockRow(e, m)}>{unlocking === String(m.id) ? <><span className="spinner" /> Açılıyor…</> : <><Icon name="key" /> Analizi aç</>}</button> : <NextLink href="/premium" className="link-quiet">Premium ile aç <Icon name="arrowRight" /></NextLink>}
                          </div>
                        )}
                        {needsScore && !saved && !canAnalyze && <p className="text-amber xs">Puan bulunamadı: {[!home && m.home, !away && m.away].filter(Boolean).join(", ")}</p>}
                        {needsScore && saved && <p className="subtle xs">Skor maç veritabanından eşitlendi; Elo sonraki tarihler için güncellendi.</p>}
                        <div className="match-row__links">
                          <span className={`badge ${badge[0]}`}>{badge[1]}</span>
                          {m.url && <a href={m.url} target="_blank" rel="noreferrer" className="link-quiet">Kaynak <Icon name="arrowUpRight" /></a>}
                          <NextLink href={href} className="link-quiet">Analiz <Icon name="arrowRight" /></NextLink>
                          {m.kind === "custom" && canEditFixtures && <button type="button" className="btn btn--danger btn--sm" onClick={(e) => removeFixture(e, m.id)}><Icon name="trash" /> Sil</button>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="card">
          <EmptyState icon="calendar" title="Bu tarihte kayıtlı maç yok" actions={<><button type="button" className="btn btn--sm" onClick={() => shift(1)}>Sonraki gün <Icon name="chevronRight" /></button>{canEditFixtures && <button type="button" className="btn btn--primary btn--sm" onClick={openDialog}><Icon name="plus" /> Fikstür ekle</button>}</>}>
            {canEditFixtures ? "Fikstür ekleyebilir veya başka bir gün seçebilirsin." : "Başka bir gün seçebilirsin."}
          </EmptyState>
        </div>
      )}

      {dialog && <FixtureDialog form={form} setForm={setForm} onClose={() => setDialog(false)} onSubmit={submitFixture} />}
    </div>
  );
}
