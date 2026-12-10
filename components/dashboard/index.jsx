"use client";

import NextLink from "next/link";
import { useMemo, useState } from "react";
import {
  completedHistory,
  data,
  getAllMatches,
  hasScore,
  isoDate,
  localDate,
  matchTime,
  outcome,
  ratingFor,
  ratingsBefore,
  teamKey,
  teamMatches,
  teamStats,
} from "@/lib/football";
import { forecastNewSystem } from "@/lib/model-comparison";
import { scoreGridFrom } from "@/lib/score-grid";
import { useFootballStore } from "@/components/store";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";
import { EmptyState, FormDots, PageHead, SectionHead } from "@/components/ui";
import { ProbSplit, Ring, ScoreBars } from "@/components/ui/viz";
import { PremiumGate, UnlockPanel, useMembership } from "@/components/membership";
import { useI18n } from "@/components/i18n";
import { FREE_COMPETITION } from "@/lib/plans.mjs";

const teamHref = (name) => `/elo?team=${encodeURIComponent(name)}`;
const analysisHref = (match) => `/analysis?id=${encodeURIComponent(String(match.id))}`;

function UpcomingCard({ match, forecast, index, onFeature, featured, locked }) {
  const { t, fmt, market } = useI18n();
  return (
    <article className={`fx-card spot reveal${featured ? " is-featured" : ""}`} style={{ "--i": Math.min(index, 8) }}>
      <div className="fx-card__top">
        <span className="fx-card__league truncate">{match.competition || t("dashboard.football")}</span>
        <span className="fx-card__time">{fmt.date(isoDate(match), { weekday: "short", day: "numeric", month: "short" })} · {matchTime(match) || "—"}</span>
      </div>
      <NextLink href={analysisHref(match)} className="fx-card__teams" aria-label={t("dashboard.analysisOf", { home: match.home, away: match.away })}>
        <span><TeamCrest name={match.home} size={34} appearance="tile" /><b className="truncate">{match.home}</b></span>
        <span><TeamCrest name={match.away} size={34} appearance="tile" /><b className="truncate">{match.away}</b></span>
      </NextLink>
      {locked ? <p className="fx-card__locked"><Icon name="lock" /> {match.competition === FREE_COMPETITION ? t("dashboard.lockedDaily") : t("dashboard.lockedPremium")}</p> : forecast?.probs ? <ProbSplit probs={forecast.probs} compact /> : <p className="subtle xs">{t("dashboard.needElo")}</p>}
      <div className="fx-card__foot">
        {forecast?.main ? (
          <span className="fx-pick"><small>{t("dashboard.pick")}</small><b className="truncate">{market(forecast.main.market, match)}</b><strong>{fmt.percent(forecast.main.p)}</strong></span>
        ) : <span className="subtle xs">{locked ? t("dashboard.pickLocked") : t("dashboard.noPick")}</span>}
        <button type="button" className="icon-btn icon-btn--sm" onClick={onFeature} aria-label={t("dashboard.featureMatch", { home: match.home, away: match.away })} title={t("dashboard.feature")}><Icon name="target" /></button>
      </div>
    </article>
  );
}

function DashboardSkeleton() {
  const { t } = useI18n();
  return (
    <div className="stack stack-lg" aria-busy="true">
      <span className="sr-only">{t("dashboard.loading")}</span>
      <div className="skeleton" style={{ height: 120, borderRadius: "var(--r-lg)" }} />
      <div className="skeleton" style={{ height: 96, borderRadius: "var(--r-lg)" }} />
      <div className="dash-grid">
        <div className="skeleton" style={{ height: 620, borderRadius: "var(--r-lg)" }} />
        <div className="stack"><div className="skeleton" style={{ height: 300, borderRadius: "var(--r-lg)" }} /><div className="skeleton" style={{ height: 300, borderRadius: "var(--r-lg)" }} /></div>
      </div>
    </div>
  );
}

export default function DashboardPage({ accuracy = null }) {
  const { fixtures, results, forecasts, hydrated } = useFootballStore();
  const { t, fmt, market, status } = useI18n();
  const today = localDate();
  const [featuredId, setFeaturedId] = useState("");
  const matches = useMemo(() => getAllMatches(fixtures, results), [fixtures, results]);
  const history = useMemo(() => completedHistory(results), [results]);

  const ranking = useMemo(() => {
    const current = ratingsBefore("9999-12-31", results);
    const playedSinceBaseline = new Map();
    for (const result of results) {
      if (result.date < data.asOf || !hasScore(result)) continue;
      for (const name of [result.home, result.away]) {
        const key = teamKey(name);
        playedSinceBaseline.set(key, (playedSinceBaseline.get(key) || 0) + 1);
      }
    }
    const unique = new Map();
    for (const team of data.ratings) {
      const key = teamKey(team.team);
      unique.set(key, { ...team, elo: current.get(key) ?? team.elo, matches: Number(team.matches || 0) + (playedSinceBaseline.get(key) || 0) });
    }
    for (const match of [...fixtures, ...results]) {
      for (const name of [match.home, match.away]) {
        if (!name) continue;
        const key = teamKey(name);
        if (unique.has(key)) continue;
        unique.set(key, ratingFor(name, current));
      }
    }
    return [...unique.values()].sort((a, b) => b.elo - a.elo || a.team.localeCompare(b.team, "tr"));
  }, [fixtures, results]);

  const ms = useMembership();
  const allUpcoming = useMemo(
    () => matches
      .filter((match) => isoDate(match) >= today && !hasScore(match) && match.status !== "Tamamlandı")
      .sort((a, b) => `${isoDate(a)}T${matchTime(a) || "23:59"}`.localeCompare(`${isoDate(b)}T${matchTime(b) || "23:59"}`)),
    [matches, today],
  );
  // Free plan: only Süper Lig fixtures are listed; analyses open with the daily unlocks.
  const upcoming = useMemo(() => allUpcoming.filter((m) => ms.canSeeCompetition(m.competition)), [allUpcoming, ms.isPremium]);
  const featured = upcoming.find((match) => String(match.id) === featuredId) || upcoming.find((match) => ms.canView(match)) || upcoming[0] || null;
  const featuredIndex = featured ? upcoming.findIndex((match) => String(match.id) === String(featured.id)) : -1;
  const currentRatings = useMemo(() => (featured ? ratingsBefore(isoDate(featured), results) : new Map()), [featured, results]);
  const homeRating = featured ? ratingFor(featured.home, currentRatings) : null;
  const awayRating = featured ? ratingFor(featured.away, currentRatings) : null;
  const storedForecast = featured ? forecasts.find((record) => String(record.matchId) === String(featured.id))?.forecast : null;
  const featuredLocked = Boolean(featured) && !ms.canView(featured);
  const featuredForecast = useMemo(
    () => (featuredLocked ? null : featured && homeRating && awayRating ? forecastNewSystem(featured, results, homeRating.elo, awayRating.elo) || storedForecast : storedForecast),
    [featured?.id, results, homeRating?.elo, awayRating?.elo, storedForecast, featuredLocked],
  );
  const grid = useMemo(() => (featuredForecast ? scoreGridFrom(featuredForecast.lh, featuredForecast.la) : null), [featuredForecast]);

  const leader = ranking[0];
  const leaderMatches = useMemo(
    () => (leader ? history.filter((match) => teamKey(match.home) === teamKey(leader.team) || teamKey(match.away) === teamKey(leader.team)) : []),
    [history, leader],
  );
  const leaderRecent = leaderMatches.slice(-5);
  const leaderStats = useMemo(() => (leader ? teamStats(leaderRecent, leader.team) : null), [leader, leaderRecent]);
  const leaderLastThree = leaderRecent.slice(-3);
  const leaderChange = useMemo(() => {
    if (!leader || !leaderLastThree.length) return null;
    const before = ratingsBefore(leaderLastThree[0].date, results).get(teamKey(leader.team));
    const now = ratingsBefore("9999-12-31", results).get(teamKey(leader.team));
    return Number.isFinite(before) && Number.isFinite(now) ? Math.round(now - before) : null;
  }, [leader, leaderLastThree, results]);
  const rankedTopFive = ranking.slice(0, 5);

  const homeForm = featured ? teamStats(teamMatches(featured.home, results, "all", isoDate(featured)), featured.home) : null;
  const awayForm = featured ? teamStats(teamMatches(featured.away, results, "all", isoDate(featured)), featured.away) : null;
  const homeVenue = featured ? teamStats(teamMatches(featured.home, results, "home", isoDate(featured)), featured.home) : null;
  const homeRecent = featured ? teamMatches(featured.home, results, "all", isoDate(featured)).slice(-5) : [];
  const awayRecent = featured ? teamMatches(featured.away, results, "all", isoDate(featured)).slice(-5) : [];
  const eloDifference = homeRating && awayRating ? Math.round(homeRating.elo - awayRating.elo) : null;
  const mainPick = featuredForecast?.main;
  const riskPick = featuredForecast?.risk;
  const confidence = t(!mainPick ? "dashboard.confUnknown" : mainPick.confidence === "cautious" ? "dashboard.confLimited" : mainPick.p >= 0.7 ? "dashboard.confHigh" : mainPick.p >= 0.6 ? "dashboard.confMidHigh" : "dashboard.confMid");
  const confidenceFill = !mainPick ? 0 : mainPick.confidence === "cautious" ? 1 : mainPick.p >= 0.7 ? 4 : mainPick.p >= 0.6 ? 3 : 2;

  // Upcoming cards: selected model's probabilities for the next fixtures (same function as the featured panel).
  const nextCards = useMemo(() => upcoming.slice(0, 9).map((match) => {
    const map = ratingsBefore(isoDate(match), results);
    const h = ratingFor(match.home, map), a = ratingFor(match.away, map);
    return { match, locked: !ms.canView(match), forecast: h && a && ms.canView(match) ? forecastNewSystem(match, results, h.elo, a.elo) : null };
  }), [upcoming, results, ms.unlocked, ms.isPremium]);
  const followTeams = ms.followTeams || [], followLeagues = ms.followLeagues || [];
  const followed = useMemo(() => (ms.isPremium ? allUpcoming.filter((m) => followLeagues.includes(m.competition) || followTeams.some((t) => teamKey(t) === teamKey(m.home) || teamKey(t) === teamKey(m.away))).slice(0, 6) : []), [allUpcoming, ms.isPremium, followTeams.join("|"), followLeagues.join("|")]);

  const todayCount = useMemo(() => matches.filter((m) => isoDate(m) === today).length, [matches, today]);
  // Next match of the user's favourite or followed teams (shown in the summary strip).
  const nextFollowed = useMemo(() => {
    const keys = new Set([ms.favoriteTeam, ...(ms.followTeams || [])].filter(Boolean).map(teamKey));
    if (!keys.size) return null;
    return allUpcoming.find((m) => keys.has(teamKey(m.home)) || keys.has(teamKey(m.away))) || null;
  }, [allUpcoming, ms.favoriteTeam, (ms.followTeams || []).join("|")]);

  const moveFeatured = (direction) => {
    if (!upcoming.length) return;
    const nextIndex = (featuredIndex + direction + upcoming.length) % upcoming.length;
    setFeaturedId(String(upcoming[nextIndex].id));
  };
  const feature = (match) => {
    setFeaturedId(String(match.id));
    if (typeof window !== "undefined") document.getElementById("featured-match")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  if (!hydrated) return <DashboardSkeleton />;

  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Istanbul" }).format(new Date()));
  const greeting = t(hour < 6 ? "dashboard.night" : hour < 12 ? "dashboard.morning" : hour < 18 ? "dashboard.afternoon" : "dashboard.evening");
  const record = (s) => t("dashboard.record", { w: s.w, d: s.d, l: s.l });

  return (
    <div className="stack stack-xl">
      <PageHead
        eyebrow={fmt.date(today, { weekday: "long", day: "numeric", month: "long" })}
        title={`${greeting},`}
        accent={t("dashboard.accent")}
        description={t("dashboard.description")}
        actions={<><NextLink href="/matches" className="btn"><Icon name="calendar" /> {t("dashboard.calendar")}</NextLink><NextLink href="/performance" className="btn btn--primary">{t("dashboard.modelPerformance")} <Icon name="arrowRight" /></NextLink></>}
        stats={[
          { label: t("dashboard.statToday"), value: todayCount, icon: "calendar", hint: fmt.date(today, { day: "numeric", month: "long" }) },
          nextFollowed
            ? { label: t("dashboard.statFollow"), text: isoDate(nextFollowed) === today ? matchTime(nextFollowed) || t("common.timeTbc") : fmt.date(isoDate(nextFollowed), { day: "numeric", month: "short" }), icon: "bookmark", hint: `${nextFollowed.home} – ${nextFollowed.away}` }
            : { label: t("dashboard.statFollow"), text: "—", icon: "bookmark", hint: t("dashboard.statFollowNone") },
          ms.isPremium
            ? { label: t("dashboard.statAccess"), text: ms.membership?.trial ? t("dashboard.statTrialDays", { n: ms.membership.daysLeft ?? 0 }) : t("dashboard.statUnlimited"), icon: "key", tone: "brand", hint: ms.membership?.trial ? t("dashboard.statTrialHint") : t("dashboard.statPremiumHint") }
            : { label: t("dashboard.statAccess"), text: `${ms.remaining ?? ms.dailyLimit} / ${ms.dailyLimit}`, icon: "key", tone: "brand", hint: t("dashboard.statFreeHint") },
          accuracy?.matches
            ? { label: t("dashboard.statAccuracy"), text: fmt.percent(accuracy.accuracy), icon: "target", hint: t("dashboard.statAccuracyHint", { hits: fmt.number(accuracy.hits), n: fmt.number(accuracy.matches) }) }
            : { label: t("dashboard.statAccuracy"), text: "—", icon: "target", hint: t("dashboard.statAccuracyNone") },
        ]}
      />

      <div className="dash-grid">
        <section id="featured-match" className="mc reveal" style={{ "--i": 2 }} aria-labelledby="mc-title">
          <div className="mc__glow" aria-hidden="true" />
          <header className="mc__head">
            <div style={{ minWidth: 0 }}>
              <span className="mc__chip"><i aria-hidden="true" /> {t("dashboard.featured")}{upcoming.length > 1 ? ` · ${featuredIndex + 1}/${upcoming.length}` : ""}</span>
              <h2 id="mc-title" className="mc__title truncate">{featured?.competition || t("dashboard.upcomingMatch")}</h2>
              <p className="mc__date">{featured ? `${fmt.date(isoDate(featured), { weekday: "long", day: "numeric", month: "long" })} · ${matchTime(featured) || t("common.timeTbc")} · ${t("common.istanbul")}` : t("dashboard.waitingFixtures")}</p>
            </div>
            <div className="mc__nav">
              <button type="button" className="icon-btn" aria-label={t("dashboard.prevMatch")} onClick={() => moveFeatured(-1)} disabled={upcoming.length < 2}><Icon name="chevronLeft" /></button>
              <button type="button" className="icon-btn" aria-label={t("dashboard.nextMatch")} onClick={() => moveFeatured(1)} disabled={upcoming.length < 2}><Icon name="chevronRight" /></button>
            </div>
          </header>

          {featured && featuredLocked ? (
            <div key={featured.id} className="mc__body reveal-fade">
              <div className="mc__versus mc__versus--locked">
                <div className="mc__team"><TeamCrest name={featured.home} size={72} appearance="tile" /><strong className="clamp-2">{featured.home}</strong><span className="mc__elo">{homeRating ? fmt.elo(homeRating.elo) : "—"} <small>Elo</small></span></div>
                <div className="mc__center"><span className="lock-orb" aria-hidden="true"><Icon name="lock" /></span></div>
                <div className="mc__team"><TeamCrest name={featured.away} size={72} appearance="tile" /><strong className="clamp-2">{featured.away}</strong><span className="mc__elo">{awayRating ? fmt.elo(awayRating.elo) : "—"} <small>Elo</small></span></div>
              </div>
              <UnlockPanel match={featured} />
            </div>
          ) : featured ? (
            <div key={featured.id} className="mc__body reveal-fade">
              <div className="mc__versus">
                <NextLink href={teamHref(featured.home)} className="mc__team">
                  <TeamCrest name={featured.home} size={84} appearance="tile" />
                  <strong className="clamp-2">{featured.home}</strong>
                  <span className="mc__elo">{homeRating ? fmt.elo(homeRating.elo) : "—"} <small>Elo</small></span>
                  {homeRecent.length ? <FormDots size="sm" results={homeRecent.map((m) => outcome(m, featured.home).result)} /> : <span className="subtle xs">{t("dashboard.noForm")}</span>}
                </NextLink>
                <div className="mc__center">
                  <Ring value={mainPick?.p} size={176} stroke={13} label={t("dashboard.probability")} sub={confidence} />
                  <div className="mc__pick">
                    <small>{t("dashboard.mainPick")}</small>
                    <strong>{mainPick ? market(mainPick.market, featured) : t("dashboard.noForecast")}</strong>
                    <div className="confidence-meter" data-filled={confidenceFill} aria-label={t("dashboard.confidenceLabel", { level: confidence })}><i /><i /><i /><i /></div>
                  </div>
                </div>
                <NextLink href={teamHref(featured.away)} className="mc__team">
                  <TeamCrest name={featured.away} size={84} appearance="tile" />
                  <strong className="clamp-2">{featured.away}</strong>
                  <span className="mc__elo">{awayRating ? fmt.elo(awayRating.elo) : "—"} <small>Elo</small></span>
                  {awayRecent.length ? <FormDots size="sm" results={awayRecent.map((m) => outcome(m, featured.away).result)} /> : <span className="subtle xs">{t("dashboard.noForm")}</span>}
                </NextLink>
              </div>
              {mainPick?.confidence === "cautious" && <p className="mc__note">{t("dashboard.cautious")}</p>}

              {featuredForecast?.probs && (
                <div className="mc__block">
                  <div className="mc__block-head"><span>{t("dashboard.resultProb")}</span><span className="num">xG {fmt.decimal(featuredForecast.lh, 2)} – {fmt.decimal(featuredForecast.la, 2)}</span></div>
                  <ProbSplit probs={featuredForecast.probs} home={featured.home} away={featured.away} />
                </div>
              )}

              <div className="mc__split">
                <div className="mc__block">
                  <div className="mc__block-head"><span>{t("dashboard.likelyScores")}</span><span>Poisson</span></div>
                  {grid ? <ScoreBars grid={grid} limit={5} /> : <p className="subtle xs">{t("dashboard.noGrid")}</p>}
                </div>
                <div className="mc__block">
                  <div className="mc__block-head"><span>{t("dashboard.reasoning")}</span></div>
                  <ul className="why">
                    <li><span className="why__icon"><Icon name="bars" /></span><span>{t("dashboard.eloGap")}</span><strong className={eloDifference < 0 ? "is-negative" : ""}>{eloDifference == null ? "—" : `${eloDifference > 0 ? "+" : ""}${eloDifference}`} · {eloDifference >= 0 ? featured.home : featured.away}</strong></li>
                    <li><span className="why__icon"><Icon name="trendUp" /></span><span>{t("dashboard.last5")}</span><strong>{homeForm?.played ? record(homeForm) : "—"} <em>vs</em> {awayForm?.played ? record(awayForm) : "—"}</strong></li>
                    <li><span className="why__icon"><Icon name="home" /></span><span>{t("dashboard.homeRecord")}</span><strong>{homeVenue?.played ? t("dashboard.homeWins", { pct: fmt.percent(homeVenue.w / homeVenue.played), n: homeVenue.played }) : t("dashboard.notEnough")}</strong></li>
                  </ul>
                </div>
              </div>

              <div className="mc__foot">
                <div className={`risk-pick${riskPick ? "" : " risk-pick--empty"}`}>
                  <span className="risk-pick__icon"><Icon name="arrowUpRight" /></span>
                  <div style={{ minWidth: 0 }}><small>{t("dashboard.riskPick")}</small><strong>{riskPick ? market(riskPick.market, featured) : t("dashboard.noRisk")}</strong></div>
                  <div className="risk-pick__prob"><small>{t("dashboard.probShort")}</small><strong>{fmt.percent(riskPick?.p)}</strong></div>
                </div>
                <NextLink href={analysisHref(featured)} className="btn btn--secondary btn--lg">{t("dashboard.detailed")} <Icon name="arrowRight" /></NextLink>
              </div>
            </div>
          ) : (
            <EmptyState icon="calendar" title={t("dashboard.noUpcoming")} actions={<NextLink href="/matches" className="btn btn--sm">{t("dashboard.calendar")}</NextLink>}>
              {t("dashboard.noUpcomingText")}
            </EmptyState>
          )}
        </section>

        <div className="dash-side">
          <section className="leader reveal" style={{ "--i": 3 }} aria-labelledby="leader-title">
            <div className="leader__photo" aria-hidden="true" />
            <div className="leader__content">
              <div className="row row--between">
                <span className="leader__rank">{t("dashboard.leaderRank")}</span>
                {leaderChange != null && <span className={`leader__change${leaderChange < 0 ? " is-negative" : ""}`}>{t("dashboard.leaderChange", { delta: `${leaderChange > 0 ? "+" : ""}${leaderChange}`, n: leaderLastThree.length })}</span>}
              </div>
              {leader ? (
                <div className="leader__title">
                  <TeamCrest name={leader.team} size={64} appearance="hero" />
                  <div style={{ minWidth: 0 }}>
                    <NextLink href={teamHref(leader.team)} id="leader-title" className="leader__name truncate">{leader.team}</NextLink>
                    <span className="leader__meta">{leader.country ? status(leader.country) : t("dashboard.leaderMeta")}</span>
                  </div>
                </div>
              ) : <h2 id="leader-title" className="leader__name">{t("dashboard.waitingTeam")}</h2>}
              <div className="leader__elo"><strong className="num">{leader ? fmt.elo(leader.elo) : "—"}</strong><span>{t("dashboard.eloPoints")}</span></div>
              <div className="leader__stats">
                <div><span>{t("dashboard.last5Short")}</span><strong>{leaderStats?.played ? record(leaderStats) : "—"}</strong></div>
                <div><span>{t("dashboard.goalsPerMatch")}</span><strong>{leaderStats?.played ? `${fmt.decimal(leaderStats.gf, 1)} · ${fmt.decimal(leaderStats.ga, 1)}` : "—"}</strong></div>
                <div><span>{t("dashboard.form")}</span>{leaderRecent.length ? <FormDots size="sm" results={leaderRecent.map((match) => outcome(match, leader.team).result)} /> : <strong>—</strong>}</div>
              </div>
            </div>
          </section>

          <section className="card card--pad reveal" style={{ "--i": 4 }} aria-labelledby="top5-title">
            <SectionHead eyebrow={t("dashboard.powerRanking")} title={t("dashboard.top5")} id="top5-title" action={<NextLink href="/elo" className="link-quiet">{t("dashboard.all")} <Icon name="arrowUpRight" /></NextLink>} />
            {rankedTopFive.length ? (
              <ol className="top5">
                {rankedTopFive.map((team, index) => {
                  const min = (ranking[Math.min(ranking.length - 1, 30)]?.elo || 1400) - 20;
                  const width = Math.max(6, ((team.elo - min) / ((rankedTopFive[0].elo - min) || 1)) * 100);
                  const recent = history.filter((match) => teamKey(match.home) === teamKey(team.team) || teamKey(match.away) === teamKey(team.team)).slice(-3);
                  return (
                    <li key={team.team} style={{ "--i": index }}>
                      <span className={`rank-badge ${index < 3 ? `rank-badge--${index + 1}` : ""}`}>{index + 1}</span>
                      <TeamCrest name={team.team} size={34} appearance="tile" />
                      <div className="top5__main">
                        <div className="top5__line"><NextLink href={teamHref(team.team)} className="truncate">{team.team}</NextLink><strong className="num">{fmt.elo(team.elo)}</strong></div>
                        <div className="top5__bar"><span style={{ "--w": `${width}%` }} /></div>
                        <div className="top5__meta"><span className="truncate">{team.country ? status(team.country) : "—"} · {t("dashboard.matchesN", { n: team.matches || 0 })}</span>{recent.length ? <FormDots size="sm" results={recent.map((match) => outcome(match, team.team).result)} /> : null}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : <EmptyState icon="trophy" title={t("dashboard.noElo")}>{t("dashboard.noEloText")}</EmptyState>}
          </section>
        </div>
      </div>

      {ms.isPremium ? (
        <section aria-labelledby="follow-title" className="stack">
          <SectionHead eyebrow="Premium" title={t("dashboard.watchlist")} id="follow-title" description={followTeams.length || followLeagues.length ? t("dashboard.watchDesc", { list: `${[...followTeams, ...followLeagues].slice(0, 4).join(", ")}${followTeams.length + followLeagues.length > 4 ? "…" : ""}` }) : t("dashboard.watchEmptyDesc")} action={<NextLink href="/account#takip" className="btn btn--sm"><Icon name="bookmark" /> {t("dashboard.editList")}</NextLink>} />
          {followed.length ? (
            <div className="fx-grid">
              {followed.map((match, index) => {
                const map = ratingsBefore(isoDate(match), results);
                const h = ratingFor(match.home, map), a = ratingFor(match.away, map);
                return <UpcomingCard key={`f-${match.id}`} match={match} forecast={h && a ? forecastNewSystem(match, results, h.elo, a.elo) : null} index={index} featured={false} onFeature={() => feature(match)} />;
              })}
            </div>
          ) : <div className="card"><EmptyState icon="bookmark" title={followTeams.length || followLeagues.length ? t("dashboard.watchNoMatches") : t("dashboard.watchEmpty")} actions={<NextLink href="/account#takip" className="btn btn--primary btn--sm">{t("dashboard.addFollow")}</NextLink>}>{t("dashboard.watchHint")}</EmptyState></div>}
        </section>
      ) : (
        <PremiumGate title={t("dashboard.gateTitle")}>{t("dashboard.gateText", { league: FREE_COMPETITION, limit: ms.dailyLimit, remaining: ms.remaining ?? ms.dailyLimit })}</PremiumGate>
      )}

      <section aria-labelledby="next-title" className="stack">
        <SectionHead eyebrow={t("dashboard.fixtures")} title={t("dashboard.nextMatches")} id="next-title" description={t("dashboard.nextDesc")} action={<NextLink href="/matches" className="btn btn--sm">{t("dashboard.allMatches")} <Icon name="arrowRight" /></NextLink>} />
        {nextCards.length ? (
          <div className="fx-grid">
            {nextCards.map(({ match, forecast, locked }, index) => (
              <UpcomingCard key={match.id} match={match} forecast={forecast} locked={locked} index={index} featured={featured && String(featured.id) === String(match.id)} onFeature={() => feature(match)} />
            ))}
          </div>
        ) : <div className="card"><EmptyState icon="calendar" title={t("dashboard.noUpcoming")}>{t("dashboard.noUpcomingHint")}</EmptyState></div>}
      </section>
    </div>
  );
}

export { data };
