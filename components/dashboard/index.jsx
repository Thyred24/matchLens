"use client";

import NextLink from "next/link";
import { useMemo, useState } from "react";
import {
  completedHistory,
  data,
  formatDate,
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
import { formatElo, formatPercent, marketLabel } from "@/lib/ui-format";
import { PremiumGate, UnlockPanel, useMembership } from "@/components/membership";

const teamHref = (name) => `/elo?team=${encodeURIComponent(name)}`;
const analysisHref = (match) => `/analysis?id=${encodeURIComponent(String(match.id))}`;

function UpcomingCard({ match, forecast, index, onFeature, featured, locked }) {
  return (
    <article className={`fx-card spot reveal${featured ? " is-featured" : ""}`} style={{ "--i": Math.min(index, 8) }}>
      <div className="fx-card__top">
        <span className="fx-card__league truncate">{match.competition || "Futbol"}</span>
        <span className="fx-card__time">{formatDate(isoDate(match), { weekday: "short", day: "numeric", month: "short" })} · {matchTime(match) || "—"}</span>
      </div>
      <NextLink href={analysisHref(match)} className="fx-card__teams" aria-label={`${match.home} – ${match.away} analizi`}>
        <span><TeamCrest name={match.home} size={34} appearance="tile" /><b className="truncate">{match.home}</b></span>
        <span><TeamCrest name={match.away} size={34} appearance="tile" /><b className="truncate">{match.away}</b></span>
      </NextLink>
      {locked ? <p className="fx-card__locked"><Icon name="lock" /> Analiz kilitli · {match.competition === "Süper Lig" ? "günlük hakla açılabilir" : "Premium"}</p> : forecast?.probs ? <ProbSplit probs={forecast.probs} compact /> : <p className="subtle xs">Olasılık için iki takımın Elo puanı gerekli.</p>}
      <div className="fx-card__foot">
        {forecast?.main ? (
          <span className="fx-pick"><small>Tahmin</small><b className="truncate">{marketLabel(forecast.main.market, match)}</b><strong>{formatPercent(forecast.main.p)}</strong></span>
        ) : <span className="subtle xs">{locked ? "Tahmin kilitli" : "Tahmin yok"}</span>}
        <button type="button" className="icon-btn icon-btn--sm" onClick={onFeature} aria-label={`${match.home} – ${match.away} maçını öne çıkar`} title="Öne çıkar"><Icon name="target" /></button>
      </div>
    </article>
  );
}

function DashboardSkeleton() {
  return (
    <div className="stack stack-lg" aria-busy="true">
      <span className="sr-only">Dashboard verileri yükleniyor…</span>
      <div className="skeleton" style={{ height: 120, borderRadius: 22 }} />
      <div className="skeleton" style={{ height: 96, borderRadius: 22 }} />
      <div className="dash-grid">
        <div className="skeleton" style={{ height: 620, borderRadius: 28 }} />
        <div className="stack"><div className="skeleton" style={{ height: 300, borderRadius: 28 }} /><div className="skeleton" style={{ height: 300, borderRadius: 28 }} /></div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { fixtures, results, forecasts, hydrated } = useFootballStore();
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
  const confidence = !mainPick ? "Belirsiz" : mainPick.confidence === "cautious" ? "Sınırlı" : mainPick.p >= 0.7 ? "Yüksek" : mainPick.p >= 0.6 ? "Orta-yüksek" : "Orta";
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
  const weekEnd = useMemo(() => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + 6); return localDate(d); }, [today]);
  const weekCount = upcoming.filter((m) => isoDate(m) <= weekEnd).length;
  const scoredSinceBaseline = results.filter((r) => hasScore(r) && r.date >= data.asOf).length;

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
  const greeting = hour < 6 ? "İyi geceler" : hour < 12 ? "Günaydın" : hour < 18 ? "İyi günler" : "İyi akşamlar";

  return (
    <div className="stack stack-xl">
      <PageHead
        eyebrow={formatDate(today, { weekday: "long", day: "numeric", month: "long" })}
        title={`${greeting},`}
        accent="maç merkezi hazır."
        description="Yaklaşan karşılaşmalar, seçili modelin olasılıkları ve güncel Elo güç dengesi tek ekranda."
        actions={<><NextLink href="/matches" className="btn"><Icon name="calendar" /> Maç takvimi</NextLink><NextLink href="/performance" className="btn btn--primary">Model performansı <Icon name="arrowRight" /></NextLink></>}
        stats={[
          { label: "Bugünkü maç", value: todayCount, icon: "calendar", hint: formatDate(today, { day: "numeric", month: "long" }) },
          { label: "Önümüzdeki 7 gün", value: weekCount, icon: "clock", hint: `${upcoming.length} ileri tarihli maç` },
          { label: "İşlenen skor", value: scoredSinceBaseline, icon: "checkCircle", tone: "brand", hint: `${formatDate(data.asOf, { day: "numeric", month: "short" })} başlangıcından beri` },
          { label: "Takım", value: ranking.length, icon: "users", hint: "Tek Elo ölçeğinde" },
        ]}
      />

      <div className="dash-grid">
        <section id="featured-match" className="mc reveal" style={{ "--i": 2 }} aria-labelledby="mc-title">
          <div className="mc__glow" aria-hidden="true" />
          <header className="mc__head">
            <div style={{ minWidth: 0 }}>
              <span className="mc__chip"><i aria-hidden="true" /> Öne çıkan maç{upcoming.length > 1 ? ` · ${featuredIndex + 1}/${upcoming.length}` : ""}</span>
              <h2 id="mc-title" className="mc__title truncate">{featured?.competition || "Yaklaşan karşılaşma"}</h2>
              <p className="mc__date">{featured ? `${formatDate(isoDate(featured), { weekday: "long", day: "numeric", month: "long" })} · ${matchTime(featured) || "Saat açıklanmadı"} · İstanbul` : "Güncel fikstür verisi bekleniyor"}</p>
            </div>
            <div className="mc__nav">
              <button type="button" className="icon-btn" aria-label="Önceki maç" onClick={() => moveFeatured(-1)} disabled={upcoming.length < 2}><Icon name="chevronLeft" /></button>
              <button type="button" className="icon-btn" aria-label="Sonraki maç" onClick={() => moveFeatured(1)} disabled={upcoming.length < 2}><Icon name="chevronRight" /></button>
            </div>
          </header>

          {featured && featuredLocked ? (
            <div key={featured.id} className="mc__body reveal-fade">
              <div className="mc__versus mc__versus--locked">
                <div className="mc__team"><TeamCrest name={featured.home} size={72} appearance="tile" /><strong className="clamp-2">{featured.home}</strong><span className="mc__elo">{homeRating ? formatElo(homeRating.elo) : "—"} <small>Elo</small></span></div>
                <div className="mc__center"><span className="lock-orb" aria-hidden="true"><Icon name="lock" /></span></div>
                <div className="mc__team"><TeamCrest name={featured.away} size={72} appearance="tile" /><strong className="clamp-2">{featured.away}</strong><span className="mc__elo">{awayRating ? formatElo(awayRating.elo) : "—"} <small>Elo</small></span></div>
              </div>
              <UnlockPanel match={featured} />
            </div>
          ) : featured ? (
            <div key={featured.id} className="mc__body reveal-fade">
              <div className="mc__versus">
                <NextLink href={teamHref(featured.home)} className="mc__team">
                  <TeamCrest name={featured.home} size={84} appearance="tile" />
                  <strong className="clamp-2">{featured.home}</strong>
                  <span className="mc__elo">{homeRating ? formatElo(homeRating.elo) : "—"} <small>Elo</small></span>
                  {homeRecent.length ? <FormDots size="sm" results={homeRecent.map((m) => outcome(m, featured.home).result)} /> : <span className="subtle xs">Form verisi yok</span>}
                </NextLink>
                <div className="mc__center">
                  <Ring value={mainPick?.p} size={176} stroke={13} label="olasılık" sub={confidence} />
                  <div className="mc__pick">
                    <small>Muhtemel tahmin</small>
                    <strong>{mainPick ? marketLabel(mainPick.market, featured) : "Tahmin hazırlanamıyor"}</strong>
                    <div className="confidence-meter" data-filled={confidenceFill} aria-label={`Güven: ${confidence}`}><i /><i /><i /><i /></div>
                  </div>
                </div>
                <NextLink href={teamHref(featured.away)} className="mc__team">
                  <TeamCrest name={featured.away} size={84} appearance="tile" />
                  <strong className="clamp-2">{featured.away}</strong>
                  <span className="mc__elo">{awayRating ? formatElo(awayRating.elo) : "—"} <small>Elo</small></span>
                  {awayRecent.length ? <FormDots size="sm" results={awayRecent.map((m) => outcome(m, featured.away).result)} /> : <span className="subtle xs">Form verisi yok</span>}
                </NextLink>
              </div>
              {mainPick?.confidence === "cautious" && <p className="mc__note">Bu maç için güvenilir analiz sınırlı; tahmin modelin ürettiği en uygun seçenektir.</p>}

              {featuredForecast?.probs && (
                <div className="mc__block">
                  <div className="mc__block-head"><span>Maç sonucu olasılığı</span><span className="num">xG {featuredForecast.lh?.toFixed(2)} – {featuredForecast.la?.toFixed(2)}</span></div>
                  <ProbSplit probs={featuredForecast.probs} home={featured.home} away={featured.away} />
                </div>
              )}

              <div className="mc__split">
                <div className="mc__block">
                  <div className="mc__block-head"><span>En olası skorlar</span><span>Poisson</span></div>
                  {grid ? <ScoreBars grid={grid} limit={5} /> : <p className="subtle xs">Skor dağılımı üretilemedi.</p>}
                </div>
                <div className="mc__block">
                  <div className="mc__block-head"><span>Tahmin gerekçesi</span></div>
                  <ul className="why">
                    <li><span className="why__icon"><Icon name="bars" /></span><span>Elo farkı</span><strong className={eloDifference < 0 ? "is-negative" : ""}>{eloDifference == null ? "—" : `${eloDifference > 0 ? "+" : ""}${eloDifference}`} · {eloDifference >= 0 ? featured.home : featured.away}</strong></li>
                    <li><span className="why__icon"><Icon name="trendUp" /></span><span>Son 5 maç</span><strong>{homeForm?.played ? `${homeForm.w}G ${homeForm.d}B ${homeForm.l}M` : "—"} <em>vs</em> {awayForm?.played ? `${awayForm.w}G ${awayForm.d}B ${awayForm.l}M` : "—"}</strong></li>
                    <li><span className="why__icon"><Icon name="home" /></span><span>İç saha</span><strong>{homeVenue?.played ? `${formatPercent(homeVenue.w / homeVenue.played)} galibiyet · ${homeVenue.played} maç` : "Yetersiz veri"}</strong></li>
                  </ul>
                </div>
              </div>

              <div className="mc__foot">
                <div className={`risk-pick${riskPick ? "" : " risk-pick--empty"}`}>
                  <span className="risk-pick__icon"><Icon name="arrowUpRight" /></span>
                  <div style={{ minWidth: 0 }}><small>Zor alternatif</small><strong>{riskPick ? marketLabel(riskPick.market, featured) : "Bu maç için alternatif üretilemedi"}</strong></div>
                  <div className="risk-pick__prob"><small>Olasılık</small><strong>{formatPercent(riskPick?.p)}</strong></div>
                </div>
                <NextLink href={analysisHref(featured)} className="btn btn--secondary btn--lg">Detaylı analiz <Icon name="arrowRight" /></NextLink>
              </div>
            </div>
          ) : (
            <EmptyState icon="calendar" title="Yaklaşan maç bulunamadı" actions={<NextLink href="/matches" className="btn btn--sm">Maç takvimi</NextLink>}>
              Şu an için ileri tarihli fikstür yok. Eşitleme çalıştıktan sonra yeni maçlar burada görünür.
            </EmptyState>
          )}
        </section>

        <div className="dash-side">
          <section className="leader reveal" style={{ "--i": 3 }} aria-labelledby="leader-title">
            <div className="leader__photo" aria-hidden="true" />
            <div className="leader__content">
              <div className="row row--between">
                <span className="leader__rank">#1 · Elo lideri</span>
                {leaderChange != null && <span className={`leader__change${leaderChange < 0 ? " is-negative" : ""}`}>{leaderChange > 0 ? "+" : ""}{leaderChange} · son {leaderLastThree.length} maç</span>}
              </div>
              {leader ? (
                <div className="leader__title">
                  <TeamCrest name={leader.team} size={64} appearance="hero" />
                  <div style={{ minWidth: 0 }}>
                    <NextLink href={teamHref(leader.team)} id="leader-title" className="leader__name truncate">{leader.team}</NextLink>
                    <span className="leader__meta">{leader.country || "Güncel sıralama lideri"}</span>
                  </div>
                </div>
              ) : <h2 id="leader-title" className="leader__name">Takım bekleniyor</h2>}
              <div className="leader__elo"><strong className="num">{leader ? formatElo(leader.elo) : "—"}</strong><span>Elo puanı</span></div>
              <div className="leader__stats">
                <div><span>Son 5</span><strong>{leaderStats?.played ? `${leaderStats.w}G ${leaderStats.d}B ${leaderStats.l}M` : "—"}</strong></div>
                <div><span>Gol / maç</span><strong>{leaderStats?.played ? `${leaderStats.gf.toFixed(1)} · ${leaderStats.ga.toFixed(1)}` : "—"}</strong></div>
                <div><span>Form</span>{leaderRecent.length ? <FormDots size="sm" results={leaderRecent.map((match) => outcome(match, leader.team).result)} /> : <strong>—</strong>}</div>
              </div>
            </div>
          </section>

          <section className="card card--pad reveal" style={{ "--i": 4 }} aria-labelledby="top5-title">
            <SectionHead eyebrow="Güç sıralaması" title="Elo ilk beş" id="top5-title" action={<NextLink href="/elo" className="link-quiet">Tümü <Icon name="arrowUpRight" /></NextLink>} />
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
                        <div className="top5__line"><NextLink href={teamHref(team.team)} className="truncate">{team.team}</NextLink><strong className="num">{formatElo(team.elo)}</strong></div>
                        <div className="top5__bar"><span style={{ "--w": `${width}%` }} /></div>
                        <div className="top5__meta"><span className="truncate">{team.country || "—"} · {team.matches || 0} maç</span>{recent.length ? <FormDots size="sm" results={recent.map((match) => outcome(match, team.team).result)} /> : null}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : <EmptyState icon="trophy" title="Elo verisi bulunamadı">Başlangıç Elo listesi yüklenemedi.</EmptyState>}
          </section>
        </div>
      </div>

      {ms.isPremium ? (
        <section aria-labelledby="follow-title" className="stack">
          <SectionHead eyebrow="Premium" title="Takip listem" id="follow-title" description={followTeams.length || followLeagues.length ? `${[...followTeams, ...followLeagues].slice(0, 4).join(", ")}${followTeams.length + followLeagues.length > 4 ? "…" : ""} için yaklaşan maçlar.` : "Takım ve lig takip ederek kendi maç listeni oluştur."} action={<NextLink href="/account#takip" className="btn btn--sm"><Icon name="bookmark" /> Listeyi düzenle</NextLink>} />
          {followed.length ? (
            <div className="fx-grid">
              {followed.map((match, index) => {
                const map = ratingsBefore(isoDate(match), results);
                const h = ratingFor(match.home, map), a = ratingFor(match.away, map);
                return <UpcomingCard key={`f-${match.id}`} match={match} forecast={h && a ? forecastNewSystem(match, results, h.elo, a.elo) : null} index={index} featured={false} onFeature={() => feature(match)} />;
              })}
            </div>
          ) : <div className="card"><EmptyState icon="bookmark" title={followTeams.length || followLeagues.length ? "Takip ettiklerinin yaklaşan maçı yok" : "Takip listen boş"} actions={<NextLink href="/account#takip" className="btn btn--primary btn--sm">Takım veya lig ekle</NextLink>}>Takip ettiğin takım ve liglerin maçları burada toplanır.</EmptyState></div>}
        </section>
      ) : (
        <PremiumGate title="Tüm ligler ve takip listeleri Premium'da">Ücretsiz planda {"Süper Lig"} maçlarını görüyor ve günde {ms.dailyLimit} analiz açabiliyorsun (bugün kalan: {ms.remaining ?? ms.dailyLimit}). Premium ile tüm liglerde sınırsız analiz, skor ısı haritası ve takım takibi açılır.</PremiumGate>
      )}

      <section aria-labelledby="next-title" className="stack">
        <SectionHead eyebrow="Fikstür" title="Sıradaki maçlar" id="next-title" description="Olasılıklar maç önü veriyle seçili modelden hesaplanır. Bir kartı öne çıkararak üstteki panelde inceleyebilirsin." action={<NextLink href="/matches" className="btn btn--sm">Tüm maçlar <Icon name="arrowRight" /></NextLink>} />
        {nextCards.length ? (
          <div className="fx-grid">
            {nextCards.map(({ match, forecast, locked }, index) => (
              <UpcomingCard key={match.id} match={match} forecast={forecast} locked={locked} index={index} featured={featured && String(featured.id) === String(match.id)} onFeature={() => feature(match)} />
            ))}
          </div>
        ) : <div className="card"><EmptyState icon="calendar" title="Yaklaşan maç bulunamadı">Yeni fikstürler eşitlendiğinde burada listelenir.</EmptyState></div>}
      </section>
    </div>
  );
}

export { data };
