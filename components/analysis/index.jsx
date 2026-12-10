"use client";

import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  data,
  evaluateMarket,
  FORECAST_VERSION,
  forecastMatch,
  getAllMatches,
  hasScore,
  isoDate,
  matchTime,
  teamKey,
  ratingFor,
  ratingsBefore,
  teamMatches,
  teamStats,
  outcome,
} from "@/lib/football";
import { forecastNewSystem } from "@/lib/model-comparison";
import { useFootballStore } from "@/components/store";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState, FormDots, SectionHead } from "@/components/ui";
import { CompareRow, ProbSplit, Ring, ScoreBars, ScoreHeatmap } from "@/components/ui/viz";
import { scoreGridFrom } from "@/lib/score-grid";
import { PremiumGate, UnlockPanel, useMembership } from "@/components/membership";
import { PicksPanel } from "@/components/analysis/picks-panel";
import { useI18n } from "@/components/i18n";


function TeamCard({ name, side, rating, results, date }) {
  const { t, fmt } = useI18n();
  const overall = teamMatches(name, results, "all", date),
    venue = teamMatches(name, results, side === "home" ? "home" : "away", date),
    os = teamStats(overall, name),
    vs = teamStats(venue, name);
  const strip = (rows) => (rows.length ? <FormDots results={rows.map((m) => outcome(m, name).result)} /> : <span className="subtle xs">{t("analysis.noData")}</span>);
  const history = (rows) =>
    rows.length ? (
      <div className="history-list">
        {rows.map((m, i) => {
          const r = outcome(m, name);
          return (
            <div key={`${m.id}-${i}`} className="history-item">
              <time dateTime={m.date}>{fmt.date(m.date, { day: "numeric", month: "short" })}</time>
              <span className="truncate">{m.home} <b>{m.homeGoals}–{m.awayGoals}</b> {m.away}</span>
              <FormDots size="sm" results={[r.result]} />
            </div>
          );
        })}
      </div>
    ) : <p className="subtle xs" style={{ paddingTop: 8 }}>{t("analysis.noMatches")}</p>;
  return (
    <section className="card card--pad reveal" style={{ "--i": side === "home" ? 2 : 3 }}>
      <div className="team-panel__head">
        <div className="row" style={{ "--gap": "12px" }}>
          <TeamCrest name={name} size={46} appearance="tile" />
          <div style={{ minWidth: 0 }}>
            <span className="eyebrow eyebrow--plain">{side === "home" ? t("common.home_side") : t("common.away_side")}</span>
            <h2 className="h3" style={{ marginTop: 4 }}>{name}</h2>
          </div>
        </div>
        <div className="team-panel__elo"><strong>{rating ? Math.round(rating.elo) : "—"}</strong><span>ELO</span></div>
      </div>
      <div className="grid-2" style={{ "--gap": "14px", padding: "16px 0", borderBottom: "1px solid var(--line)" }}>
        <div className="stack stack-xs">
          <span className="subtle xs">{t("analysis.overallForm")}</span>
          {strip(overall)}
          <span className="subtle xs">{t("analysis.formLine", { n: os.played, w: os.w, d: os.d, l: os.l })}</span>
        </div>
        <div className="stack stack-xs">
          <span className="subtle xs">{side === "home" ? t("analysis.homeForm") : t("analysis.awayForm")}</span>
          {strip(venue)}
          <span className="subtle xs">{t("analysis.formLine", { n: vs.played, w: vs.w, d: vs.d, l: vs.l })}</span>
        </div>
      </div>
      <details className="disclosure" open>
        <summary>{t("analysis.lastOverall", { n: overall.length })}</summary>
        {history(overall)}
      </details>
      <details className="disclosure">
        <summary>{side === "home" ? t("analysis.lastHome") : t("analysis.lastAway")} · {venue.length}</summary>
        {history(venue)}
      </details>
    </section>
  );
}

function AnalysisContent() {
  const params = useSearchParams(),
    id = params.get("id"),
    { fixtures, results, forecasts, write, hydrated } = useFootballStore(),
    [status, setStatus] = useState("");
  const ms = useMembership();
  const { t, fmt, market } = useI18n();
  const [tab, setTab] = useState("pick");
  const [followBusy, setFollowBusy] = useState(false);
  const tabsRef = useRef(null);
  const matches = useMemo(() => getAllMatches(fixtures, results), [fixtures, results]),
    match = matches.find((m) => String(m.id) === String(id)),
    date = match ? isoDate(match) : "",
    rmap = ratingsBefore(date, results);
  let home = match ? ratingFor(match.home, rmap) : null,
    away = match ? ratingFor(match.away, rmap) : null;
  if (match?.kind === "history" && match.homeEloBefore != null && match.awayEloBefore != null) {
    home = { team: match.home, elo: Number(match.homeEloBefore) };
    away = { team: match.away, elo: Number(match.awayEloBefore) };
  }
  const ho = match ? teamStats(teamMatches(match.home, results, "all", date), match.home) : null,
    ao = match ? teamStats(teamMatches(match.away, results, "all", date), match.away) : null,
    hv = match ? teamStats(teamMatches(match.home, results, "home", date), match.home) : null,
    av = match ? teamStats(teamMatches(match.away, results, "away", date), match.away) : null;
  const generatedForecast = match && home && away ? forecastMatch(match, home, away, ho, ao, hv, av) : null;
  const experimentalForecast = useMemo(
    () => (match && home && away ? forecastNewSystem(match, results, home.elo, away.elo) : null),
    [match?.id, results, home?.elo, away?.elo],
  );
  const saved = forecasts.find((f) => String(f.matchId) === String(id)),
    result = results.find((r) => String(r.matchId) === String(id));
  const settled = Boolean(result && hasScore(result)) || match?.status === "Tamamlandı" || hasScore(match);
  const useSavedForecast = saved?.forecast && (Number(saved.version || 0) >= FORECAST_VERSION || settled),
    backtest = saved?.predictionType === "backtest";
  const forecast = experimentalForecast
    ? {
        ...experimentalForecast,
        homeElo: home?.elo,
        awayElo: away?.elo,
        exact: experimentalForecast.exact || { x: Math.floor(experimentalForecast.lh), y: Math.floor(experimentalForecast.la) },
        ...((useSavedForecast && saved?.comparison?.learned) || {}),
      }
    : null;
  const finalScore = result && hasScore(result) ? `${result.homeGoals} – ${result.awayGoals}` : hasScore(match) ? `${match.homeGoals} – ${match.awayGoals}` : null;
  useEffect(() => {
    if (!hydrated || !match || !generatedForecast) return;
    const existing = forecasts.find((f) => String(f.matchId) === String(match.id));
    if (existing && (Number(existing.version || 0) >= FORECAST_VERSION || settled)) { setStatus(""); return; }
    if (settled) return;
    const snapshot = {
      matchId: String(match.id),
      date,
      home: match.home,
      away: match.away,
      competition: match.competition,
      createdAt: existing?.createdAt || new Date().toISOString(),
      version: FORECAST_VERSION,
      predictionType: "pre-match",
      forecast: { ...generatedForecast, homeElo: home.elo, awayElo: away.elo },
    };
    const next = existing ? forecasts.map((f) => (String(f.matchId) === String(match.id) ? snapshot : f)) : [...forecasts, snapshot];
    write("futbol-elo-forecasts-v1", next);
  }, [hydrated, match?.id, generatedForecast?.main?.market, generatedForecast?.risk?.market, settled]);

  if (!hydrated) {
    return (
      <div className="stack stack-lg" aria-busy="true">
        <span className="sr-only">{t("analysis.loading")}</span>
        <div className="skeleton" style={{ height: 300, borderRadius: "var(--r-lg)" }} />
        <div className="grid-2"><div className="skeleton skeleton--block" style={{ height: 320 }} /><div className="skeleton skeleton--block" style={{ height: 320 }} /></div>
      </div>
    );
  }

  if (!match)
    return (
      <div className="stack stack-lg">
        <NextLink href="/matches" className="link-quiet"><Icon name="arrowLeft" /> {t("analysis.backToMatches")}</NextLink>
        <div className="card">
          <EmptyState icon="search" title={t("analysis.notFound")} actions={<NextLink href="/matches" className="btn btn--primary btn--sm">{t("analysis.openCalendar")}</NextLink>}>
            {t("analysis.notFoundText")}
          </EmptyState>
        </div>
      </div>
    );

  const e = (pick) => {
    if (!result) return null;
    const ok = evaluateMarket(pick?.market, match, result);
    return ok === null ? { label: t("analysis.notScored"), tone: "neutral" } : { label: ok ? t("analysis.hit") : t("analysis.miss"), tone: ok ? "success" : "danger" };
  };
  const timeLabel = matchTimeLabel(match);
  const viewable = ms.canView(match);
  const grid = forecast ? scoreGridFrom(forecast.lh, forecast.la) : null;
  const mainState = forecast ? e(forecast.main) : null;
  const riskState = forecast ? e(forecast.risk) : null;
  const rate = (st) => (st?.played ? st.w / st.played : null);
  const homeRecent = teamMatches(match.home, results, "all", date).slice(-5);
  const awayRecent = teamMatches(match.away, results, "all", date).slice(-5);
  const pctFmt = (v) => fmt.percent0(v);

  // In-page navigation: one section at a time instead of one very long page.
  const TABS = [
    { id: "pick", label: t("analysis.tabPick"), icon: "target" },
    { id: "scores", label: t("analysis.tabScores"), icon: "grid" },
    { id: "form", label: t("analysis.tabForm"), icon: "activity" },
    { id: "mine", label: t("analysis.tabMine"), icon: "bookmark" },
  ];
  const openTab = (id, focus = false) => {
    setTab(id);
    if (focus && typeof window !== "undefined") {
      tabsRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  };
  const onTabKey = (event) => {
    const index = TABS.findIndex((x) => x.id === tab);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length];
    setTab(next.id);
    document.getElementById(`an-tab-${next.id}`)?.focus();
  };

  // "Next match": the next fixture after this one (same order as the match list) that the user can see.
  const nextMatch = matches
    .filter((m) => String(m.id) !== String(match.id) && !hasScore(m) && m.status !== "Tamamlandı" && ms.canSeeCompetition(m.competition))
    .map((m) => ({ m, key: `${isoDate(m)}T${matchTime(m) || "23:59"}` }))
    .filter((x) => x.key > `${date}T${matchTime(match) || "23:59"}` || (x.key === `${date}T${matchTime(match) || "23:59"}` && String(x.m.id) > String(match.id)))
    .sort((a, b) => a.key.localeCompare(b.key) || String(a.m.id).localeCompare(String(b.m.id)))[0]?.m || null;

  // Follow: Premium members follow both teams of the fixture; others are sent to the Premium page.
  const followed = new Set((ms.followTeams || []).map(teamKey));
  const isFollowing = followed.has(teamKey(match.home)) && followed.has(teamKey(match.away));
  const toggleFollow = async () => {
    setFollowBusy(true);
    const current = ms.followTeams || [];
    const pair = [match.home, match.away];
    const next = isFollowing ? current.filter((x) => !pair.some((p) => teamKey(p) === teamKey(x))) : [...current, ...pair.filter((p) => !followed.has(teamKey(p)))];
    const res = await ms.savePreferences({ followTeams: next });
    setFollowBusy(false);
    setStatus(res.ok ? t(isFollowing ? "analysis.unfollowed" : "analysis.followedMatch", { home: match.home, away: match.away }) : t(res.fallback));
  };

  return (
    <div className="stack stack-lg">
      <div className="row row--between row--wrap reveal">
        <NextLink href="/matches" className="btn btn--ghost btn--sm"><Icon name="arrowLeft" /> {t("analysis.backToMatches")}</NextLink>
        <div className="row row--wrap" style={{ "--gap": "10px" }}>
          {backtest && <span className="badge badge--warning">{t("analysis.backtest")}</span>}
          {nextMatch && <span className="an-next">{t("analysis.nextMatch")} <NextLink href={`/analysis?id=${encodeURIComponent(String(nextMatch.id))}`}>{nextMatch.home} – {nextMatch.away} <Icon name="arrowRight" /></NextLink></span>}
        </div>
      </div>

      <section className="an-hero reveal" style={{ "--i": 1 }} aria-label={t("analysis.fixture")}>
        <svg className="an-hero__pitch" viewBox="0 0 1000 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="none" stroke="#9ff0dd" strokeWidth="2"><rect x="20" y="20" width="960" height="560" rx="14" /><path d="M500 20 V580" /><circle cx="500" cy="300" r="90" /><path d="M20 160 H190 V440 H20" /><path d="M980 160 H810 V440 H980" /></g></svg>
        <div className="an-hero__meta">
          <span className="an-comp"><Icon name="trophy" /> {match.competition || t("analysis.competition")}{match.stage ? ` · ${match.stage}` : ""}</span>
          <span>{fmt.date(date)}{timeLabel}</span>
          {!finalScore && viewable && (
            <span className="an-hero__actions">
              {ms.isPremium
                ? <button type="button" className="btn btn--sm an-hero__ghost" aria-pressed={isFollowing} disabled={followBusy} onClick={toggleFollow}><Icon name={isFollowing ? "check" : "bookmark"} /> {isFollowing ? t("analysis.following") : t("analysis.follow")}</button>
                : <NextLink href="/premium" className="btn btn--sm an-hero__ghost" title={t("matches.premiumOnly")}><Icon name="lock" /> {t("analysis.follow")}</NextLink>}
              {forecast && <button type="button" className="btn btn--sm btn--primary" onClick={() => openTab("mine", true)}><Icon name="edit" /> {t("analysis.savePick")}</button>}
            </span>
          )}
        </div>
        <div className="an-hero__teams">
          <div className="an-team">
            <small>{t("analysis.homeCaps")}</small>
            <TeamCrest name={match.home} size={84} appearance="hero" />
            <h2>{match.home}</h2>
            <span className="elo">{home ? Math.round(home.elo) : "—"} <small>Elo</small></span>
            {homeRecent.length ? <FormDots size="sm" results={homeRecent.map((m) => outcome(m, match.home).result)} /> : null}
          </div>
          <div className="an-center">
            {finalScore ? <div className="an-score"><small>{t("analysis.finalScore")}</small><strong>{finalScore}</strong></div> : !viewable ? <span className="lock-orb lock-orb--dark" aria-label={t("analysis.locked")}><Icon name="lock" /></span> : forecast ? <Ring value={forecast.main?.p} size={150} stroke={11} tone="light" label={t("analysis.mainPickLower")} /> : <span className="vs-chip">VS</span>}
          </div>
          <div className="an-team">
            <small>{t("analysis.awayCaps")}</small>
            <TeamCrest name={match.away} size={84} appearance="hero" />
            <h2>{match.away}</h2>
            <span className="elo">{away ? Math.round(away.elo) : "—"} <small>Elo</small></span>
            {awayRecent.length ? <FormDots size="sm" results={awayRecent.map((m) => outcome(m, match.away).result)} /> : null}
          </div>
        </div>
        {viewable && forecast?.probs && <ProbSplit probs={forecast.probs} home={match.home} away={match.away} dark />}
      </section>

      {!viewable ? (
        <UnlockPanel match={match} />
      ) : !forecast ? (
        <Alert tone="warning" title={t("analysis.noForecastTitle")}>{t("analysis.noForecastText")}</Alert>
      ) : (
        <>
          <div className="an-tabs-wrap" ref={tabsRef}>
            <div className="tabs an-tabs" role="tablist" aria-label={t("analysis.sections")} onKeyDown={onTabKey}>
              {TABS.map((x) => (
                <button key={x.id} id={`an-tab-${x.id}`} type="button" role="tab" aria-selected={tab === x.id} aria-controls={`an-panel-${x.id}`} tabIndex={tab === x.id ? 0 : -1} onClick={() => openTab(x.id)}>
                  <Icon name={x.icon} /> {x.label}
                </button>
              ))}
            </div>
          </div>

          <div id="an-panel-pick" role="tabpanel" aria-labelledby="an-tab-pick" hidden={tab !== "pick"}>
            <div className="an-grid">
            <section className="card card--pad-lg reveal" style={{ "--i": 2 }} aria-labelledby="pick-title">
              <SectionHead eyebrow={t("analysis.pickEyebrow")} title={t("analysis.pickTitle")} id="pick-title" description={t("analysis.pickDesc")} action={<span className="badge badge--mint badge--dot">{t("analysis.selectedModel")}</span>} />
              <div className="pick-hero">
                <Ring value={forecast.main?.p} size={168} stroke={13} label={t("analysis.modelProb")} />
                <div className="pick-hero__body">
                  <span className="eyebrow eyebrow--plain">{t("analysis.mainPick")}</span>
                  <div className="pick-hero__market">{forecast.main?.market ? market(forecast.main.market, match) : t("analysis.noPick")}</div>
                  <p className="muted small">{forecast.main ? (forecast.main.p >= 0.6 ? t("analysis.supported") : t("analysis.limited")) : ""}</p>
                  {forecast.main?.confidence === "cautious" && <p className="text-amber xs">{t("analysis.cautious")}</p>}
                  <div className="pick-hero__meta">
                    {mainState && <span className={`badge badge--${mainState.tone} badge--wrap`}>{mainState.label}</span>}
                    <span className="badge badge--neutral">{t("analysis.likelyScore", { x: forecast.exact.x, y: forecast.exact.y })}</span>
                    <span className="badge badge--neutral">xG {fmt.decimal(forecast.lh, 2)} – {fmt.decimal(forecast.la, 2)}</span>
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 20 }}>
                {forecast.risk ? (
                  <div className="risk-pick">
                    <span className="risk-pick__icon"><Icon name="arrowUpRight" /></span>
                    <div style={{ minWidth: 0 }}>
                      <small>{t("analysis.riskPick")}</small>
                      <strong>{market(forecast.risk.market, match)}</strong>
                      <span className="subtle xs">{t("analysis.fairOdds", { odds: fmt.decimal(1 / forecast.risk.p, 2) })}{forecast.risk.confidence === "cautious" ? t("analysis.limitedTag") : ""}</span>
                      {riskState && <div style={{ marginTop: 6 }}><span className={`badge badge--${riskState.tone} badge--wrap`}>{riskState.label}</span></div>}
                    </div>
                    <div className="risk-pick__prob"><small>{t("analysis.probability")}</small><strong>{fmt.percent(forecast.risk.p)}</strong></div>
                  </div>
                ) : <div className="pick-card pick-card--empty"><span className="eyebrow eyebrow--plain">{t("analysis.riskPick")}</span><p className="muted small" style={{ marginTop: 8 }}>{t("analysis.noRisk")}</p></div>}
              </div>
              <details className="inset an-basis" open style={{ marginTop: 18 }}>
                <summary className="h3">{t("analysis.basisTitle")}</summary>
                <ul className="bullet-list">
                  <li>{t("analysis.basis1", { team: match.home, n: Math.round((forecast.homeElo ?? home.elo) + 60 - (forecast.awayElo ?? away.elo)) })}</li>
                  <li>{t("analysis.basis2")}</li>
                  <li>{t("analysis.basis3", { xg: `${fmt.decimal(forecast.lh, 2)}–${fmt.decimal(forecast.la, 2)}` })}</li>
                </ul>
              </details>
            </section>
          <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="cmp-title">
            <SectionHead eyebrow={t("analysis.h2hEyebrow")} title={t("analysis.h2hTitle")} id="cmp-title" description={t("analysis.h2hDesc")} />
            <div className="cmp-head">
              <div><TeamCrest name={match.home} size={30} appearance="tile" /><b className="truncate">{match.home}</b></div>
              <em>vs</em>
              <div><TeamCrest name={match.away} size={30} appearance="tile" /><b className="truncate">{match.away}</b></div>
            </div>
            <div className="cmp-list">
              <CompareRow label="Elo" home={home?.elo} away={away?.elo} format={(v) => Math.round(v)} />
              <CompareRow label={t("analysis.winRate")} home={rate(ho)} away={rate(ao)} format={pctFmt} />
              <CompareRow label={t("analysis.venueForm")} home={rate(hv)} away={rate(av)} format={pctFmt} />
              <CompareRow label={t("analysis.goalsFor")} home={ho?.played ? ho.gf : null} away={ao?.played ? ao.gf : null} format={(v) => fmt.decimal(v, 2)} />
              <CompareRow label={t("analysis.goalsAgainst")} home={ho?.played ? ho.ga : null} away={ao?.played ? ao.ga : null} format={(v) => fmt.decimal(v, 2)} higherIsBetter={false} />
              <CompareRow label={t("analysis.recorded")} home={ho?.played} away={ao?.played} format={(v) => v} />
            </div>
            <p className="subtle xs" style={{ marginTop: 16 }}>{t("analysis.venueNote")}</p>
          </section>
            </div>
          </div>

          <div id="an-panel-scores" role="tabpanel" aria-labelledby="an-tab-scores" hidden={tab !== "scores"}>
            <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="prob-title">
              <SectionHead eyebrow={t("analysis.gridEyebrow")} title={t("analysis.gridTitle")} id="prob-title" description={t("analysis.gridDesc")} />
              {ms.isPremium ? <div className="grid-2" style={{ "--gap": "22px", alignItems: "start" }}>
                <ScoreHeatmap grid={grid} home={match.home} away={match.away} />
                <div className="stack">
                  <div className="metric-tiles metric-tiles--goals">
                    <div className="metric-tile"><small>{t("analysis.expectedGoals")}</small><strong>{fmt.decimal(forecast.lh, 2)}<em>–</em>{fmt.decimal(forecast.la, 2)}</strong><span className="truncate">{match.home} · {match.away}</span></div>
                    <div className="metric-tile"><small>{t("analysis.likelyScoreShort")}</small><strong>{forecast.exact.x}<em>–</em>{forecast.exact.y}</strong><span>{t("analysis.darkCell")}</span></div>
                  </div>
                  <ScoreBars grid={grid} limit={5} />
                </div>
              </div> : <PremiumGate title={t("analysis.gridGateTitle")}>{t("analysis.gridGateText")}</PremiumGate>}
            </section>
          </div>

          <div id="an-panel-form" role="tabpanel" aria-labelledby="an-tab-form" hidden={tab !== "form"}>
            <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
              <TeamCard name={match.home} side="home" rating={home} results={results} date={date} />
              <TeamCard name={match.away} side="away" rating={away} results={results} date={date} />
            </div>
          </div>

          <div id="an-panel-mine" role="tabpanel" aria-labelledby="an-tab-mine" hidden={tab !== "mine"}>
            <PicksPanel match={match} forecast={forecast} settled={settled} />
          </div>
        </>
      )}

      <p className="subtle xs">{t("analysis.footnote")}</p>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
function matchTimeLabel(match) {
  const t = match.time || String(match.kickoff || "").slice(11, 16);
  return t ? ` · ${t}` : "";
}
export default function AnalysisClient() {
  return <AnalysisContent />;
}
export { data };
