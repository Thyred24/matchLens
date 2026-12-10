"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import NextLink from "next/link";
import {
  competitionNames,
  data,
  getAllMatches,
  hasScore,
  isoDate,
  kickoffPassed,
  localDate,
  matchTime,
  ratingFor,
  teamKey,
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
import { useI18n } from "@/components/i18n";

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
  const { t } = useI18n();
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
            <span className="eyebrow">{t("matches.calendar")}</span>
            <h2 id="fixture-title" className="h2">{t("matches.addFixture")}</h2>
          </div>
          <button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={onClose} aria-label={t("common.close")}><Icon name="close" /></button>
        </div>
        <p className="muted small" style={{ marginBottom: 16 }}>{t("matches.dialogHint")}</p>
        <div className="stack">
          <div className="grid-2" style={{ "--gap": "12px" }}>
            <div className="field">
              <label htmlFor="fx-date">{t("common.date")}</label>
              <input id="fx-date" ref={firstRef} className="input" type="date" min={data.asOf} required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="fx-competition">{t("common.competition")}</label>
              <div className="select-wrap">
                <select id="fx-competition" className="select" required value={form.competition} onChange={(e) => setForm({ ...form, competition: e.target.value })}>
                  {competitionNames.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
            </div>
          </div>
          <div className="grid-2" style={{ "--gap": "12px" }}>
            <div className="field">
              <label htmlFor="fx-home">{t("common.home_side")}</label>
              <input id="fx-home" className="input" list="next-team-options" required value={form.home} onChange={(e) => setForm({ ...form, home: e.target.value })} placeholder={t("matches.teamName")} />
            </div>
            <div className="field">
              <label htmlFor="fx-away">{t("common.away_side")}</label>
              <input id="fx-away" className="input" list="next-team-options" required value={form.away} onChange={(e) => setForm({ ...form, away: e.target.value })} placeholder={t("matches.teamName")} />
            </div>
          </div>
          <datalist id="next-team-options">{data.ratings.map((r) => <option key={r.team} value={r.team} />)}</datalist>
          <div className="grid-2" style={{ "--gap": "12px" }}>
            <div className="field">
              <label htmlFor="fx-time">{t("matches.kickoff")}</label>
              <input id="fx-time" className="input" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="fx-stage">{t("matches.stage")}</label>
              <input id="fx-stage" className="input" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} placeholder={t("matches.stagePlaceholder")} />
            </div>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" className="btn btn--primary"><Icon name="check" /> {t("matches.saveMatch")}</button>
        </div>
      </form>
    </div>
  );
}

export default function MatchesPage() {
  const { fixtures, results, forecasts, write, saveMessage, setSaveMessage, hydrated } = useFootballStore();
  const ms = useMembership();
  const { t, fmt, market, message } = useI18n();
  const canEditFixtures = Boolean(ms.membership?.isAdmin);
  const [unlocking, setUnlocking] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const unlockRow = async (e, match) => {
    e.preventDefault(); e.stopPropagation();
    setUnlocking(String(match.id)); setUnlockError("");
    const result = await ms.unlock(match.id);
    setUnlocking("");
    if (!result.ok) setUnlockError(result.error ? message(result.error) : t(result.fallback));
  };
  const [date, setDate] = useState(localDate()),
    [competition, setCompetition] = useState("all"),
    [scope, setScope] = useState("all"),
    [sortBy, setSortBy] = useState("time"),
    [expanded, setExpanded] = useState(() => new Set()),
    [dialog, setDialog] = useState(false),
    [form, setForm] = useState({ date: localDate(), competition: competitionNames[0] || "", home: "", away: "", time: "20:00", stage: "" });
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("competition");
    if (value && competitionNames.includes(value)) setCompetition(value);
  }, []);
  const all = useMemo(() => getAllMatches(fixtures, results), [fixtures, results]);
  // Quick filters: Turkish clubs (by the team's Elo country) and the user's favourite / followed teams.
  const followKeys = new Set([ms.favoriteTeam, ...(ms.followTeams || [])].filter(Boolean).map(teamKey));
  const scopeMap = ratingsBefore(date, results);
  const isTurkish = (m) => [m.home, m.away].some((name) => ratingFor(name, scopeMap)?.country === "Türkiye");
  const isFollowed = (m) => followKeys.has(teamKey(m.home)) || followKeys.has(teamKey(m.away));
  const inScope = (m) => scope === "turkish" ? isTurkish(m) : scope === "followed" ? isFollowed(m) : true;
  const visible = all
    .filter((m) => isoDate(m) === date && (competition === "all" || m.competition === competition) && ms.canSeeCompetition(m.competition) && inScope(m))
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
  const dayVisible = dayAll.filter((m) => ms.canSeeCompetition(m.competition));
  const turkishCount = dayVisible.filter(isTurkish).length;
  const followedCount = dayVisible.filter(isFollowed).length;
  const GROUP_PREVIEW = 6;
  const finishedCount = visible.filter((m) => resultMap.has(String(m.id)) || hasScore(m)).length;
  const awaitingCount = visible.filter((m) => eligible(m) && !resultMap.has(String(m.id)) && !hasScore(m) && kickoffPassed(m)).length;
  const groups = [];
  for (const m of visible) {
    const key = m.competition || t("matches.other");
    let g = groups.find((x) => x.name === key);
    if (!g) { g = { name: key, rows: [] }; groups.push(g); }
    g.rows.push(m);
  }
  // Sorting by "highest probability" uses the same Lens Form v1.0 main pick that the rows show.
  const probCache = new Map();
  const pickProb = (m) => {
    const id = String(m.id);
    if (!probCache.has(id)) {
      const h = ratingFor(m.home, rmap), a = ratingFor(m.away, rmap);
      probCache.set(id, h && a && ms.canView(m) && eligible(m) ? Number(forecastNewSystem(m, results, h.elo, a.elo)?.main?.p || 0) : 0);
    }
    return probCache.get(id);
  };
  let rowIndex = -1;

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow={t("matches.eyebrow")}
        title={isToday ? t("matches.todays") : fmt.date(date, { day: "numeric", month: "long" })}
        accent={t("matches.accent")}
        description={t("matches.description")}
        actions={canEditFixtures ? <button type="button" className="btn btn--primary" disabled={!hydrated} onClick={openDialog}><Icon name="plus" /> {t("matches.addFixture")}</button> : !ms.isPremium ? <span className="badge badge--warning badge--dot">{t("matches.freeQuota", { remaining: ms.remaining ?? ms.dailyLimit, limit: ms.dailyLimit })}</span> : null}
      >
        {hydrated && (
          <p className="page-summary">
            <span><strong>{fmt.number(visible.length)}</strong> {t(visible.length === 1 ? "matches.sumMatchOne" : "matches.sumMatchMany")}</span>
            {visible.length > 0 && <span>{ready === pending.length && ready > 0 ? t("matches.sumAllReady") : <><strong>{fmt.number(ready)}</strong> {t("matches.sumReady")}</>}</span>}
            {awaitingCount > 0 && <span className="page-summary__warn"><strong>{fmt.number(awaitingCount)}</strong> {t("matches.sumAwaiting")}</span>}
            {finishedCount > 0 && <span><strong>{fmt.number(finishedCount)}</strong> {t("matches.sumFinished")}</span>}
            {canEditFixtures && pending.length - ready > 0 && <span className="page-summary__warn"><strong>{fmt.number(pending.length - ready)}</strong> {t("matches.sumMissing")}</span>}
          </p>
        )}
      </PageHead>

      <div className="stack stack-sm reveal" style={{ "--i": 2 }}>
        <div className="day-strip">
          <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label={t("matches.prevDay")}><Icon name="chevronLeft" /></button>
          <div className="day-strip__days" role="group" aria-label={t("matches.pickDay")}>
            {days.map((d) => {
              const count = dayCounts.get(d) || 0;
              return (
                <button key={d} type="button" className={`day-pill${d === localDate() ? " is-today" : ""}`} aria-pressed={d === date} onClick={() => setDate(d)} aria-label={t("matches.dayLabel", { date: fmt.date(d), n: count })}>
                  <small>{d === localDate() ? t("common.today") : fmt.date(d, { weekday: "short" })}</small>
                  <strong>{fmt.date(d, { day: "numeric" })}</strong>
                  <span className={count ? "has" : undefined}>{hydrated ? count : "–"}</span>
                </button>
              );
            })}
          </div>
          <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label={t("matches.nextDay")}><Icon name="chevronRight" /></button>
          <div className="day-strip__tools">
            <input type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t("matches.pickDate")} lang={fmt.tag} />
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDate(localDate())} disabled={isToday}>{t("common.today")}</button>
          </div>
        </div>
        <div className="chip-bar">
        <div className="chip-row" role="group" aria-label={t("matches.compFilter")}>
          <button type="button" className="chip" aria-pressed={competition === "all"} onClick={() => setCompetition("all")}>{ms.isPremium ? t("matches.allComps") : t("matches.accessible")} <em>{dayAll.length - hiddenCount}</em></button>
          {competitionNames.filter((x) => compCounts.get(x) || competition === x).map((x) => ms.canSeeCompetition(x) ? (
            <button key={x} type="button" className="chip" aria-pressed={competition === x} onClick={() => setCompetition(competition === x ? "all" : x)} disabled={!compCounts.get(x) && competition !== x}>{x} <em>{compCounts.get(x) || 0}</em></button>
          ) : (
            <NextLink key={x} href="/premium" className="chip chip--locked" title={t("matches.premiumOnly")}><Icon name="lock" />{x} <em>{compCounts.get(x) || 0}</em></NextLink>
          ))}
          <span className="chip-row__sep" aria-hidden="true" />
          <button type="button" className="chip" aria-pressed={scope === "turkish"} onClick={() => setScope(scope === "turkish" ? "all" : "turkish")}>{t("matches.scopeTurkish")} <em>{turkishCount}</em></button>
          <button type="button" className="chip" aria-pressed={scope === "followed"} onClick={() => setScope(scope === "followed" ? "all" : "followed")} disabled={!followKeys.size && scope !== "followed"} title={!followKeys.size ? t("matches.scopeFollowedNone") : undefined}>{t("matches.scopeFollowed")} <em>{followedCount}</em></button>

        </div>
        <label className="chip-row__sort"><span>{t("matches.sortLabel")}</span>
            <span className="select-wrap select-wrap--sm">
              <select className="select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="time">{t("matches.sortTime")}</option>
                <option value="prob">{t("matches.sortProb")}</option>
              </select>
            </span>
          </label>
        </div>
      </div>

      {!ms.isPremium && hiddenCount > 0 && <PremiumGate compact title={t("matches.moreMatches", { n: hiddenCount })}>{t("matches.moreMatchesText", { league: FREE_COMPETITION })}</PremiumGate>}
      {unlockError && <Alert tone="warning">{unlockError}</Alert>}
      {saveMessage && <Alert tone={/kaydedildi|saklandı/i.test(saveMessage) ? "success" : "warning"}>{saveMessage}</Alert>}

      {!hydrated ? (
        <div className="match-list" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 104, borderRadius: "var(--r-lg)" }} />)}</div>
      ) : visible.length ? (
        <div className="stack stack-lg">
          {groups.map((group) => (
            <section key={group.name} className="comp-group" aria-label={group.name}>
              <div className="comp-group__head"><span className="comp-group__dot" aria-hidden="true" /><h2>{group.name}</h2><span>{t("matches.matchesN", { n: group.rows.length })}</span></div>
              <div className="match-list">
                {(sortBy === "prob" ? [...group.rows].sort((a, b) => pickProb(b) - pickProb(a)) : group.rows).filter((_, i) => expanded.has(group.name) || i < GROUP_PREVIEW).map((m) => {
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
                  const badge = hasFinal ? ["badge--success", saved ? t("matches.synced") : t("matches.finished")] : done ? ["badge--neutral", t("matches.finished")] : passed ? ["badge--warning", t("matches.awaiting")] : canAnalyze ? ["badge--mint badge--dot", t("matches.ready")] : ["badge--warning", t("matches.eloMissing")];
                  const href = `/analysis?id=${encodeURIComponent(String(m.id))}`;
                  const scoreText = saved ? `${saved.homeGoals} – ${saved.awayGoals}` : hasScore(m) ? `${m.homeGoals} – ${m.awayGoals}` : null;
                  return (
                    <article key={m.id} className="card match-row reveal" style={{ "--status": statusColor, "--i": Math.min(rowIndex, 8) }}>
                      <div className="match-row__time">
                        <strong className={scoreText ? "is-score" : undefined}>{scoreText || matchTime(m) || "—"}</strong>
                        <span>{scoreText ? t("matches.fullTime") : m.kind === "seed" || m.kind === "custom" ? t("common.istanbulTime") : fmt.date(isoDate(m), { day: "numeric", month: "short" })}</span>
                        {m.stage && <span className="truncate">{m.stage}</span>}
                      </div>
                      <NextLink href={href} className="match-row__teams" aria-label={t("matches.analysisOf", { home: m.home, away: m.away })}>
                        <div className="match-row__team">
                          <TeamCrest name={m.home} size={42} appearance="tile" />
                          <div style={{ minWidth: 0 }}><strong className="clamp-2">{m.home}</strong><span>{home ? Math.round(home.elo) : "—"} Elo</span></div>
                        </div>
                        <div className="match-row__mid">{learned?.probs ? <ProbSplit probs={learned.probs} compact /> : !viewable && canAnalyze ? <span className="match-row__lock"><Icon name="lock" /> {t("matches.locked")}</span> : <span className="match-row__vs">VS</span>}</div>
                        <div className="match-row__team match-row__team--away">
                          <TeamCrest name={m.away} size={42} appearance="tile" />
                          <div style={{ minWidth: 0 }}><strong className="clamp-2">{m.away}</strong><span>{away ? Math.round(away.elo) : "—"} Elo</span></div>
                        </div>
                      </NextLink>
                      <div className="match-row__info">
                        {canAnalyze && learned?.main ? (
                          <div className="pick-chip"><small>{t("matches.pick")}</small><b className="truncate">{market(learned.main.market, m)}</b><strong>{fmt.percent0(learned.main.p || 0)}</strong></div>
                        ) : null}
                        {canAnalyze && viewable && <p className="match-row__alt">{t("matches.riskAlt")} <b>{learned?.risk?.market ? market(learned.risk.market, m) : "—"}</b></p>}
                        {canAnalyze && !viewable && (
                          <div className="locked-pick">
                            <span><Icon name="lock" /> {t("matches.pickLocked")}</span>
                            {ms.canUnlock(m) ? <button type="button" className="btn btn--secondary btn--sm" disabled={unlocking === String(m.id)} onClick={(e) => unlockRow(e, m)}>{unlocking === String(m.id) ? <><span className="spinner" /> {t("matches.unlocking")}</> : <><Icon name="key" /> {t("matches.unlock")}</>}</button> : <NextLink href="/premium" className="link-quiet">{t("matches.premiumUnlock")} <Icon name="arrowRight" /></NextLink>}
                          </div>
                        )}
                        {needsScore && !saved && !canAnalyze && <p className="text-amber xs">{t("matches.noRating", { teams: [!home && m.home, !away && m.away].filter(Boolean).join(", ") })}</p>}
                        {needsScore && saved && <p className="subtle xs">{t("matches.syncedNote")}</p>}
                        <div className="match-row__links">
                          <span className={`badge ${badge[0]}`}>{badge[1]}</span>
                          {m.url && <a href={m.url} target="_blank" rel="noreferrer" className="link-quiet">{t("matches.source")} <Icon name="arrowUpRight" /></a>}
                          <NextLink href={href} className="link-quiet">{t("matches.analysis")} <Icon name="arrowRight" /></NextLink>
                          {m.kind === "custom" && canEditFixtures && <button type="button" className="btn btn--danger btn--sm" onClick={(e) => removeFixture(e, m.id)}><Icon name="trash" /> {t("common.delete")}</button>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {group.rows.length > GROUP_PREVIEW && (
                <button type="button" className="btn btn--ghost btn--sm comp-group__more" aria-expanded={expanded.has(group.name)} onClick={() => setExpanded((prev) => { const next = new Set(prev); next.has(group.name) ? next.delete(group.name) : next.add(group.name); return next; })}>
                  {expanded.has(group.name) ? t("matches.showLess") : t("matches.showAll", { n: group.rows.length - GROUP_PREVIEW })} <Icon name={expanded.has(group.name) ? "chevronLeft" : "chevronDown"} />
                </button>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="card">
          <EmptyState icon="calendar" title={t("matches.empty")} actions={<><button type="button" className="btn btn--sm" onClick={() => shift(1)}>{t("matches.nextDay")} <Icon name="chevronRight" /></button>{canEditFixtures && <button type="button" className="btn btn--primary btn--sm" onClick={openDialog}><Icon name="plus" /> {t("matches.addFixture")}</button>}</>}>
            {canEditFixtures ? t("matches.emptyAdmin") : t("matches.emptyUser")}
          </EmptyState>
        </div>
      )}

      {dialog && <FixtureDialog form={form} setForm={setForm} onClose={() => setDialog(false)} onSubmit={submitFixture} />}
    </div>
  );
}
