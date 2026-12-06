"use client";

import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  data,
  evaluateMarket,
  FORECAST_VERSION,
  forecastMatch,
  formatDate,
  getAllMatches,
  hasScore,
  isoDate,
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


function TeamCard({ name, side, rating, results, date }) {
  const overall = teamMatches(name, results, "all", date),
    venue = teamMatches(name, results, side === "home" ? "home" : "away", date),
    os = teamStats(overall, name),
    vs = teamStats(venue, name);
  const strip = (rows) => (rows.length ? <FormDots results={rows.map((m) => outcome(m, name).result)} /> : <span className="subtle xs">Henüz veri yok</span>);
  const history = (rows) =>
    rows.length ? (
      <div className="history-list">
        {rows.map((m, i) => {
          const r = outcome(m, name);
          return (
            <div key={`${m.id}-${i}`} className="history-item">
              <time dateTime={m.date}>{formatDate(m.date, { day: "numeric", month: "short" })}</time>
              <span className="truncate">{m.home} <b>{m.homeGoals}–{m.awayGoals}</b> {m.away}</span>
              <FormDots size="sm" results={[r.result]} />
            </div>
          );
        })}
      </div>
    ) : <p className="subtle xs" style={{ paddingTop: 8 }}>Kayıtlı maç yok.</p>;
  return (
    <section className="card card--pad reveal" style={{ "--i": side === "home" ? 2 : 3 }}>
      <div className="team-panel__head">
        <div className="row" style={{ "--gap": "12px" }}>
          <TeamCrest name={name} size={46} appearance="tile" />
          <div style={{ minWidth: 0 }}>
            <span className="eyebrow eyebrow--plain">{side === "home" ? "Ev sahibi" : "Deplasman"}</span>
            <h2 className="h3" style={{ marginTop: 4 }}>{name}</h2>
          </div>
        </div>
        <div className="team-panel__elo"><strong>{rating ? Math.round(rating.elo) : "—"}</strong><span>ELO</span></div>
      </div>
      <div className="grid-2" style={{ "--gap": "14px", padding: "16px 0", borderBottom: "1px solid var(--line)" }}>
        <div className="stack stack-xs">
          <span className="subtle xs">Genel form</span>
          {strip(overall)}
          <span className="subtle xs">{os.played} maç · {os.w}G {os.d}B {os.l}M</span>
        </div>
        <div className="stack stack-xs">
          <span className="subtle xs">{side === "home" ? "İç saha formu" : "Deplasman formu"}</span>
          {strip(venue)}
          <span className="subtle xs">{vs.played} maç · {vs.w}G {vs.d}B {vs.l}M</span>
        </div>
      </div>
      <details className="disclosure" open>
        <summary>Genel son {overall.length} maç</summary>
        {history(overall)}
      </details>
      <details className="disclosure">
        <summary>{side === "home" ? "Son iç saha maçları" : "Son deplasman maçları"} · {venue.length}</summary>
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
        <span className="sr-only">Maç analizi yükleniyor…</span>
        <div className="skeleton" style={{ height: 300, borderRadius: 22 }} />
        <div className="grid-2"><div className="skeleton skeleton--block" style={{ height: 320 }} /><div className="skeleton skeleton--block" style={{ height: 320 }} /></div>
      </div>
    );
  }

  if (!match)
    return (
      <div className="stack stack-lg">
        <NextLink href="/matches" className="link-quiet"><Icon name="arrowLeft" /> Maçlara dön</NextLink>
        <div className="card">
          <EmptyState icon="search" title="Maç bulunamadı" actions={<NextLink href="/matches" className="btn btn--primary btn--sm">Maç takvimini aç</NextLink>}>
            Bağlantıdaki maç kaydı bulunamadı. Maç listesinden karşılaşmayı yeniden aç.
          </EmptyState>
        </div>
      </div>
    );

  const e = (pick) => {
    if (!result) return null;
    const ok = evaluateMarket(pick?.market, match, result);
    return ok === null ? { label: "Puanlanamadı", tone: "neutral" } : { label: ok ? "Olumlu · tahmin tuttu" : "Olumsuz · tahmin tutmadı", tone: ok ? "success" : "danger" };
  };
  const timeLabel = matchTimeLabel(match);
  const viewable = ms.canView(match);
  const grid = forecast ? scoreGridFrom(forecast.lh, forecast.la) : null;
  const mainState = forecast ? e(forecast.main) : null;
  const riskState = forecast ? e(forecast.risk) : null;
  const rate = (st) => (st?.played ? st.w / st.played : null);
  const homeRecent = teamMatches(match.home, results, "all", date).slice(-5);
  const awayRecent = teamMatches(match.away, results, "all", date).slice(-5);
  const pctFmt = (v) => `%${Math.round(v * 100)}`;

  return (
    <div className="stack stack-lg">
      <div className="row row--between row--wrap reveal">
        <NextLink href="/matches" className="btn btn--ghost btn--sm"><Icon name="arrowLeft" /> Maçlara dön</NextLink>
        <div className="row row--wrap" style={{ "--gap": "8px" }}>
          <span className={`badge ${backtest ? "badge--warning" : "badge--info"}`}>{backtest ? "Geriye dönük model testi" : "Maç önü analizi"}</span>
          <NextLink href="/performance" className="btn btn--sm"><Icon name="chart" /> Performans</NextLink>
        </div>
      </div>

      <section className="an-hero reveal" style={{ "--i": 1 }} aria-label="Karşılaşma">
        <svg className="an-hero__pitch" viewBox="0 0 1000 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="none" stroke="#9ff0dd" strokeWidth="2"><rect x="20" y="20" width="960" height="560" rx="14" /><path d="M500 20 V580" /><circle cx="500" cy="300" r="90" /><path d="M20 160 H190 V440 H20" /><path d="M980 160 H810 V440 H980" /></g></svg>
        <div className="an-hero__meta">
          <span className="an-comp"><Icon name="trophy" /> {match.competition || "Turnuva"}{match.stage ? ` · ${match.stage}` : ""}</span>
          <span>{formatDate(date)}{timeLabel}</span>
        </div>
        <div className="an-hero__teams">
          <div className="an-team">
            <small>EV SAHİBİ</small>
            <TeamCrest name={match.home} size={84} appearance="hero" />
            <h2>{match.home}</h2>
            <span className="elo">{home ? Math.round(home.elo) : "—"} <small>Elo</small></span>
            {homeRecent.length ? <FormDots size="sm" results={homeRecent.map((m) => outcome(m, match.home).result)} /> : null}
          </div>
          <div className="an-center">
            {finalScore ? <div className="an-score"><small>MAÇ SKORU</small><strong>{finalScore}</strong></div> : !viewable ? <span className="lock-orb lock-orb--dark" aria-label="Analiz kilitli"><Icon name="lock" /></span> : forecast ? <Ring value={forecast.main?.p} size={150} stroke={11} tone="light" label="muhtemel tahmin" /> : <span className="vs-chip">VS</span>}
          </div>
          <div className="an-team">
            <small>DEPLASMAN</small>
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
        <Alert tone="warning" title="Bu maç için tahmin üretilemiyor.">İki takımın da Elo puanı bulunmalı. Son maç verileri aşağıda görüntülenebilir.</Alert>
      ) : (
        <div className="an-grid">
          <div className="stack stack-lg">
            <section className="card card--pad-lg reveal" style={{ "--i": 2 }} aria-labelledby="pick-title">
              <SectionHead eyebrow="Maç önü tahmini" title="Yeni model tahmini" id="pick-title" description="Seçili model · öğrenen gol dağılımı. Takım golleri, maç golleri ve uygun birleşik pazarlar değerlendirilir." action={<span className="badge badge--mint badge--dot">Seçilen model</span>} />
              <div className="pick-hero">
                <Ring value={forecast.main?.p} size={168} stroke={13} label="model olasılığı" />
                <div className="pick-hero__body">
                  <span className="eyebrow eyebrow--plain">Muhtemel tahmin</span>
                  <div className="pick-hero__market">{forecast.main?.market || "Tahmin üretilemedi"}</div>
                  <p className="muted small">{forecast.main ? (forecast.main.p >= 0.6 ? "Modelin desteklediği ana beklenti." : "Seçenekler içinde en yüksek olasılık; güven seviyesi sınırlı.") : ""}</p>
                  {forecast.main?.confidence === "cautious" && <p className="text-amber xs">Bu maç için güvenilir analiz yeterli değil; sınırlı analize göre tahmin budur.</p>}
                  <div className="pick-hero__meta">
                    {mainState && <span className={`badge badge--${mainState.tone} badge--wrap`}>{mainState.label}</span>}
                    <span className="badge badge--neutral">En olası skor {forecast.exact.x} – {forecast.exact.y}</span>
                    <span className="badge badge--neutral">xG {forecast.lh.toFixed(2)} – {forecast.la.toFixed(2)}</span>
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 20 }}>
                {forecast.risk ? (
                  <div className="risk-pick">
                    <span className="risk-pick__icon"><Icon name="arrowUpRight" /></span>
                    <div style={{ minWidth: 0 }}>
                      <small>Zor alternatif</small>
                      <strong>{forecast.risk.market}</strong>
                      <span className="subtle xs">Model adil oranı ≈ {(1 / forecast.risk.p).toFixed(2)} · bahis sitesi oranı değildir.{forecast.risk.confidence === "cautious" ? " · Sınırlı analiz" : ""}</span>
                      {riskState && <div style={{ marginTop: 6 }}><span className={`badge badge--${riskState.tone} badge--wrap`}>{riskState.label}</span></div>}
                    </div>
                    <div className="risk-pick__prob"><small>Olasılık</small><strong>{(forecast.risk.p * 100).toFixed(1)}%</strong></div>
                  </div>
                ) : <div className="pick-card pick-card--empty"><span className="eyebrow eyebrow--plain">Zor alternatif</span><p className="muted small" style={{ marginTop: 8 }}>Bu maç için uygun bir alternatif üretilemedi.</p></div>}
              </div>
            </section>

            <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="prob-title">
              <SectionHead eyebrow="Yeni sistemin gol beklentisi" title="Skor olasılık haritası" id="prob-title" description="Her hücre, seçili modelin gol beklentisinden hesaplanan kesin skor olasılığıdır." />
              {ms.isPremium ? <div className="grid-2" style={{ "--gap": "22px", alignItems: "start" }}>
                <ScoreHeatmap grid={grid} home={match.home} away={match.away} />
                <div className="stack">
                  <div className="metric-tiles metric-tiles--goals">
                    <div className="metric-tile"><small>Beklenen gol</small><strong>{forecast.lh.toFixed(2)}<em>–</em>{forecast.la.toFixed(2)}</strong><span className="truncate">{match.home} · {match.away}</span></div>
                    <div className="metric-tile"><small>En olası skor</small><strong>{forecast.exact.x}<em>–</em>{forecast.exact.y}</strong><span>Isı haritasında koyu hücre</span></div>
                  </div>
                  <ScoreBars grid={grid} limit={5} />
                </div>
              </div> : <PremiumGate title="Skor olasılık haritası Premium'da">Kesin skor olasılıkları ve en olası skor dağılımı Premium üyelere açıktır. Ana tahmin ve zor alternatif ücretsiz planda da görünür.</PremiumGate>}
              <div className="inset" style={{ marginTop: 18 }}>
                <h3 className="h3" style={{ marginBottom: 10 }}>Seçilen modelin değerlendirme dayanağı</h3>
                <ul className="bullet-list">
                  <li>Elo ve saha avantajı {match.home} tarafında {Math.round((forecast.homeElo ?? home.elo) + 60 - (forecast.awayElo ?? away.elo))} puan gösteriyor.</li>
                  <li>Model, takımların geçmiş performansını ve maç öncesi Elo gücünü değerlendirir.</li>
                  <li>Beklenen gol: {forecast.lh.toFixed(2)}–{forecast.la.toFixed(2)}. Yeni model, maç öncesi takım gücü ve geçmiş gol dağılımlarını kullanır.</li>
                </ul>
              </div>
            </section>
          </div>

          <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="cmp-title">
            <SectionHead eyebrow="Kafa kafaya" title="Takım karşılaştırması" id="cmp-title" description="Maç tarihinden önceki kayıtlı maçlara göre." />
            <div className="cmp-head">
              <div><TeamCrest name={match.home} size={30} appearance="tile" /><b className="truncate">{match.home}</b></div>
              <em>vs</em>
              <div><TeamCrest name={match.away} size={30} appearance="tile" /><b className="truncate">{match.away}</b></div>
            </div>
            <div className="cmp-list">
              <CompareRow label="Elo" home={home?.elo} away={away?.elo} format={(v) => Math.round(v)} />
              <CompareRow label="Galibiyet oranı" home={rate(ho)} away={rate(ao)} format={pctFmt} />
              <CompareRow label={"Saha formu"} home={rate(hv)} away={rate(av)} format={pctFmt} />
              <CompareRow label="Attığı gol / maç" home={ho?.played ? ho.gf : null} away={ao?.played ? ao.gf : null} format={(v) => v.toFixed(2)} />
              <CompareRow label="Yediği gol / maç" home={ho?.played ? ho.ga : null} away={ao?.played ? ao.ga : null} format={(v) => v.toFixed(2)} higherIsBetter={false} />
              <CompareRow label="Kayıtlı maç" home={ho?.played} away={ao?.played} format={(v) => v} />
            </div>
            <p className="subtle xs" style={{ marginTop: 16 }}>Saha formu: ev sahibinin iç saha, deplasman takımının dış saha maçları.</p>
          </section>
        </div>
      )}

      {viewable && <PicksPanel match={match} forecast={forecast} settled={settled} />}

      {viewable && <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
        <TeamCard name={match.home} side="home" rating={home} results={results} date={date} />
        <TeamCard name={match.away} side="away" rating={away} results={results} date={date} />
      </div>}
      <p className="subtle xs">Model yaklaşımı: Elo farkı, saha avantajı, son 5 maçın golleri ve Poisson skor dağılımı. Kayıtlı maç önü tahmin, skor girildikten sonra değişmez. Olasılıklar sonuç garantisi değildir.</p>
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
