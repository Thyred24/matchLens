"use client";

import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";
import { backfillCompletedForecasts, competitionNames, evaluateMarket, getAllMatches } from "@/lib/football";
import { useI18n } from "@/components/i18n";
import { compareCompletedModels } from "@/lib/model-comparison";
import { useFootballStore } from "@/components/store";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState, PageHead, ProbBar, SectionHead, TablePager } from "@/components/ui";
import { HitStrip, Ring } from "@/components/ui/viz";
import { PremiumGate, useMembership } from "@/components/membership";
import { downloadCsv } from "@/lib/csv";

// Market family of a pick, for the Premium "pazar" filter (display-only grouping).
export function marketFamily(market) {
  const parts = String(market || "").split(" + ");
  if (!market) return "Diğer";
  if (parts.length > 1) return "Birleşik";
  const p = parts[0];
  if (/^(MS1|MS2|Beraberlik)$/.test(p)) return "Maç sonucu";
  if (/^(1\.5|2\.5|3\.5|4\.5) (Üst|Alt)$/.test(p)) return "Alt / Üst";
  if (/KG|Karşılıklı/.test(p)) return "Karşılıklı gol";
  if (/^HMS/.test(p)) return "Handikap";
  if (/(0\.5|1\.5) (Üst|Alt)$/.test(p)) return "Takım golü";
  return "Diğer";
}
const MARKET_FAMILIES = ["Maç sonucu", "Alt / Üst", "Karşılıklı gol", "Takım golü", "Handikap", "Birleşik", "Diğer"];

const competitionKey = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("tr")
    .replace(/(?:\s+|\b)(?:20\d{2}|2\d)[\s/\-–—]*(?:20\d{2}|2\d)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
// Outcome keys → catalog keys (display only). Helpers take the i18n bundle `L` from useI18n().
const outcomeNames = { MS1: "common.home_side", Beraberlik: "common.draw", MS2: "common.away_side" };

function predictionLabel(L, probabilities) {
  if (!probabilities?.length) return "—";
  const index = probabilities.indexOf(Math.max(...probabilities));
  const key = ["MS1", "Beraberlik", "MS2"][index];
  return `${L.t(outcomeNames[key])} · ${L.fmt.percent0(probabilities[index])}`;
}

function hitBadge(L, hit, waiting) {
  if (waiting) return <span className="badge badge--neutral">{L.t("performance.awaitingScore")}</span>;
  if (hit === null || hit === undefined) return <span className="badge badge--neutral">{L.t("performance.notScored")}</span>;
  return hit ? <span className="badge badge--success">{L.t("performance.hit")}</span> : <span className="badge badge--danger">{L.t("performance.miss")}</span>;
}

function pickCell(L, pick, match) {
  return pick ? (
    <div className="pick-cell">
      <b>{L.market(pick.market, match)}</b>
      <span>{L.t("performance.probability", { pct: L.fmt.percent(Number(pick.p || 0)) })}</span>
      {pick.confidence === "cautious" && <span className="text-amber">{L.t("performance.limited")}</span>}
      {hitBadge(L, pick.hit)}
    </div>
  ) : <span className="subtle xs">{L.t("performance.noAlt")}</span>;
}

export default function PerformancePage() {
  const { fixtures, forecasts, results, hydrated } = useFootballStore();
  const ms = useMembership();
  // Technical details (training size, record types, model comparison notes) are for administrators only.
  const isAdmin = Boolean(ms.membership?.isAdmin);
  const L = useI18n();
  const { t, fmt } = L;
  const [market, setMarket] = useState("all");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [competition, setCompetition] = useState("all"),
    [tab, setTab] = useState("evaluation");
  const all = useMemo(() => {
    const matchById = new Map(getAllMatches(fixtures, results).map((m) => [String(m.id), m]));
    const completedBackfill = backfillCompletedForecasts(fixtures, results, forecasts).forecasts;
    return completedBackfill
      .filter((f) => f.forecast?.main || f.forecast?.risk)
      .map((f) => {
        const result = results.find((r) => String(r.matchId) === String(f.matchId)) || null;
        const match = matchById.get(String(f.matchId));
        return {
          ...match,
          ...f,
          result,
          competition: String(f.competition || "").trim() || String(result?.competition || "").trim() || match?.competition || "",
          date: f.date || result?.date || match?.date || match?.kickoff?.slice(0, 10) || "",
          home: match?.home || f.home || result?.home || "",
          away: match?.away || f.away || result?.away || "",
        };
      });
  }, [fixtures, forecasts, results]);
  const options = [...new Set([...competitionNames, ...all.map((r) => r.competition), ...results.map((r) => r.competition)].filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
  const records = all
    .filter((r) => (!from || r.date >= from) && (!to || r.date <= to) && (competition === "all" || competitionKey(r.competition) === competitionKey(competition)))
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const comparison = useMemo(() => (hydrated ? compareCompletedModels(all, results, { from, to, competition }) : null), [all, results, hydrated, from, to, competition]);
  const allRows = [...(comparison?.rows || [])].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  const comparisonRows = market === "all" ? allRows : allRows.filter((row) => marketFamily(row.learnedMain?.market) === market);
  // Pre-match records vs. backtests, shown separately to every user (summary only).
  const typeById = new Map(all.map((r) => [String(r.matchId), r.predictionType === "backtest" ? "backtest" : "prematch"]));
  const splitOf = (type) => {
    const rows = allRows.filter((row) => typeById.get(String(row.matchId)) === type);
    const rated = rows.filter((row) => row.learnedMain?.hit === true || row.learnedMain?.hit === false);
    const hits = rated.filter((row) => row.learnedMain.hit === true).length;
    const dates = rows.map((row) => row.date).filter(Boolean).sort();
    return { matches: rows.length, rated: rated.length, hits, rate: rated.length ? hits / rated.length : null, from: dates[0], to: dates.at(-1) };
  };
  const prematch = splitOf("prematch"), backtest = splitOf("backtest");
  const periodDates = allRows.map((row) => row.date).filter(Boolean).sort();
  const period = periodDates.length ? `${fmt.date(periodDates[0], { day: "numeric", month: "short", year: "numeric" })} – ${fmt.date(periodDates.at(-1), { day: "numeric", month: "short", year: "numeric" })}` : "—";
  const marketSummary = market === "all" ? null : (() => { const rated = comparisonRows.filter((r) => r.learnedMain?.hit === true || r.learnedMain?.hit === false); const hits = rated.filter((r) => r.learnedMain.hit).length; return { rated: rated.length, hits, rate: rated.length ? hits / rated.length : null }; })();
  const exportCsv = () => downloadCsv(`matchlens-performans-${new Date().toISOString().slice(0, 10)}.csv`, [
    t("performance.csvHead"),
    ...comparisonRows.map((row) => [row.date, row.competition, row.home, row.away, `${row.result.homeGoals}-${row.result.awayGoals}`, typeById.get(String(row.matchId)) === "backtest" ? t("performance.backtestShort") : t("performance.prematchShort"), row.learnedMain?.market ? L.market(row.learnedMain.market, row) : "", row.learnedMain ? (row.learnedMain.p * 100).toFixed(1) : "", row.learnedMain?.hit == null ? t("performance.notScored") : row.learnedMain.hit ? t("performance.hit") : t("performance.miss"), row.learnedRisk?.market ? L.market(row.learnedRisk.market, row) : "", row.learnedRisk ? (row.learnedRisk.p * 100).toFixed(1) : "", row.learnedRisk?.hit == null ? t("performance.notScored") : row.learnedRisk.hit ? t("performance.hit") : t("performance.miss")]),
  ]);
  const comparisonById = new Map(comparisonRows.map((row) => [String(row.matchId), row]));
  const displayRecords = records.map((record) => {
    const modelRow = comparisonById.get(String(record.matchId));
    const forecast = record.comparison?.learned || (modelRow ? { main: modelRow.learnedMain, risk: modelRow.learnedRisk } : null) || { main: null, risk: null };
    return { ...record, forecast };
  });
  const learned = comparison && !comparison.unavailable ? comparison.models?.learned : null;
  // Display-only summaries built from the same evaluated rows (hit flags come from compareCompletedModels).
  const chronological = [...comparisonRows].reverse();
  const recentHits = chronological.slice(-40).map((row) => ({ hit: row.learnedMain?.hit ?? null, title: `${row.home} – ${row.away} · ${row.learnedMain?.market ? L.market(row.learnedMain.market, row) : "—"}` }));
  const leagues = (() => {
    const map = new Map();
    for (const row of comparisonRows) {
      const hit = row.learnedMain?.hit;
      if (hit !== true && hit !== false) continue;
      const g = map.get(row.competition) || { name: row.competition || t("matches.other"), hits: 0, matches: 0 };
      g.matches += 1; if (hit) g.hits += 1;
      map.set(row.competition, g);
    }
    return [...map.values()].filter((g) => g.matches >= 3).map((g) => ({ ...g, accuracy: g.hits / g.matches })).sort((a, b) => b.accuracy - a.accuracy || b.matches - a.matches);
  })();
  useEffect(() => { setPage(1); }, [tab, from, to, competition, market]);
  const pageOf = (list) => list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const clear = () => { setFrom(""); setTo(""); setCompetition("all"); setMarket("all"); };
  const filtered = Boolean(from || to || competition !== "all" || market !== "all");
  const preMatchCount = records.filter((r) => r.predictionType !== "backtest").length;

  return (
    <div className="stack stack-lg">
      <PageHead
        title={t("performance.title")}
        accent={t("performance.accent")}
        description={t("performance.description")}
        loading={!comparison}
        stats={learned ? [
          { label: t("performance.statEvaluated"), value: comparison.evaluationMatches, icon: "layers", hint: isAdmin ? t("performance.statTraining", { n: comparison.trainingMatches }) : t("performance.statEvaluatedHint") },
          { label: t("performance.statMain"), value: (learned.main.accuracy || 0) * 100, decimals: 1, ...(L.locale === "tr" ? { prefix: "%" } : { suffix: "%" }), icon: "target", tone: "brand", hint: t("performance.statHits", { hits: learned.main.hits, n: learned.main.matches }) },
          { label: t("performance.statBrier"), value: learned.brier, decimals: 3, icon: "activity", hint: isAdmin ? `${t("performance.lowerBetter")} · ${t("performance.logLoss", { v: fmt.decimal(learned.logLoss, 3) })}` : t("performance.lowerBetter") },
        ] : comparison ? [{ label: t("performance.statEvaluated"), text: "—", icon: "layers" }] : null}
      >
        {learned && period && <p className="page-summary page-summary--quiet">{t("performance.periodLine", { period })}</p>}
      </PageHead>

      {isAdmin && <Alert tone="neutral">{t("performance.ended")}</Alert>}

      {ms.isPremium ? <div className="toolbar reveal" style={{ "--i": 1 }}>
        <div className="field"><label htmlFor="perf-from">{t("performance.fromDate")}</label><input id="perf-from" className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="field"><label htmlFor="perf-to">{t("performance.toDate")}</label><input id="perf-to" className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="field field--grow">
          <label htmlFor="perf-competition">{t("performance.leagueComp")}</label>
          <div className="select-wrap">
            <select id="perf-competition" className="select" value={competition} onChange={(e) => setCompetition(e.target.value)}>
              <option value="all">{t("performance.allLeagues")}</option>
              {options.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="perf-market">{t("performance.market")}</label>
          <div className="select-wrap">
            <select id="perf-market" className="select" value={market} onChange={(e) => setMarket(e.target.value)}>
              <option value="all">{t("performance.allMarkets")}</option>
              {MARKET_FAMILIES.map((x) => <option key={x} value={x}>{L.market(x)}</option>)}
            </select>
          </div>
        </div>
        <div className="toolbar__end">
          <button type="button" className="btn btn--ghost" onClick={clear} disabled={!filtered}><Icon name="refresh" /> {t("performance.clear")}</button>
          <button type="button" className="btn" onClick={exportCsv} disabled={!comparisonRows.length}><Icon name="download" /> {t("performance.csv")}</button>
        </div>
      </div> : null}

      {!comparison ? (
        <div className="grid-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 240, borderRadius: "var(--r-lg)" }} />)}</div>
      ) : comparison.unavailable ? (
        <Alert tone="warning">{comparison.unavailable}</Alert>
      ) : (
        <>
          <section className="card reveal" style={{ "--i": 2 }} aria-labelledby="perf-model-title">
            <div style={{ padding: "22px 24px 0" }}>
              <SectionHead eyebrow={t("performance.modelEyebrow")} title={t("performance.modelTitle")} id="perf-model-title" description={isAdmin ? t("performance.modelDesc", { training: comparison.trainingMatches, evaluated: comparison.evaluationMatches }) : t("performance.modelDescUser", { evaluated: comparison.evaluationMatches })} action={<span className="badge badge--success badge--dot">{t("performance.activeModel")}</span>} />
            </div>
            <div className="perf-hero">
              <div className="perf-gauge">
                <Ring value={learned?.main?.accuracy} size={150} stroke={12} label={t("performance.hitRate")} />
                <h3>{t("performance.mainPick")}</h3>
                <span className="perf-gauge__count">{learned?.main?.hits ?? 0} / {learned?.main?.matches ?? 0}</span>
                <p>{t("performance.mainText")}{learned?.main?.cautious > 0 ? t("performance.cautiousN", { n: learned.main.cautious }) : ""}</p>
              </div>
              <div className="perf-gauge">
                <Ring value={learned?.risk?.accuracy} size={150} stroke={12} tone="amber" label={t("performance.hitRate")} />
                <h3>{t("performance.riskPick")}</h3>
                <span className="perf-gauge__count">{learned?.risk?.hits ?? 0} / {learned?.risk?.matches ?? 0}</span>
                <p>{t("performance.riskText")}{learned?.risk?.cautious > 0 ? t("performance.cautiousN", { n: learned.risk.cautious }) : ""}</p>
              </div>
              <div className="perf-gauge">
                <Ring value={learned?.matches ? learned.accuracy : null} size={150} stroke={12} tone="blue" label={t("performance.correct")} />
                <h3>{t("performance.oneXtwo")}</h3>
                <span className="perf-gauge__count">{learned?.hits ?? 0} / {learned?.matches ?? 0}</span>
                <p>{t("performance.oneXtwoText")}</p>
              </div>
            </div>
          </section>

          {isAdmin && <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="perf-split-title">
            <SectionHead eyebrow={t("performance.typeEyebrow")} title={t("performance.typeTitle")} id="perf-split-title" description={t("performance.typeDesc", { period })} />
            <div className="split-cards">
              {[[t("performance.prematchSaved"), prematch, "info"], [t("performance.backtest"), backtest, "warning"]].map(([title, x, tone]) => (
                <div key={title} className="split-card">
                  <span className={`badge badge--${tone}`}>{title}</span>
                  <strong className="split-card__rate">{x.rate == null ? "—" : fmt.percent(x.rate)}</strong>
                  <span className="split-card__n">{t("performance.splitN", { hits: x.hits, rated: x.rated, n: x.matches })}</span>
                  <span className="subtle xs">{x.from ? `${fmt.date(x.from, { day: "numeric", month: "short" })} – ${fmt.date(x.to, { day: "numeric", month: "short", year: "numeric" })}` : t("performance.noRecords")}</span>
                  {x.rated > 0 && x.rated < 30 && <span className="text-amber xs">{t("performance.smallSample")}</span>}
                </div>
              ))}
            </div>
          </section>}

          {ms.isPremium && marketSummary && <Alert tone="info">{t("performance.marketSummary", { market: L.market(market), hits: marketSummary.hits, rated: marketSummary.rated, rate: marketSummary.rate != null ? ` · ${fmt.percent(marketSummary.rate)}` : "" })}</Alert>}

          {ms.isPremium ? <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
            <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="perf-recent-title">
              <SectionHead eyebrow={t("performance.timeline")} title={t("performance.lastN", { n: recentHits.length })} id="perf-recent-title" description={t("performance.timelineDesc")} />
              {recentHits.length ? <HitStrip items={recentHits} /> : <p className="subtle small">{t("performance.noFiltered")}</p>}
              {recentHits.length > 0 && <div className="metric-tiles" style={{ marginTop: 18 }}>
                <div className="metric-tile"><small>{t("performance.rangeHits")}</small><strong>{recentHits.filter((x) => x.hit === true).length} / {recentHits.filter((x) => x.hit != null).length}</strong></div>
                <div className="metric-tile"><small>{t("performance.statBrier")}</small><strong>{learned?.brier != null ? fmt.decimal(learned.brier, 3) : "—"}</strong><span>{t("performance.lowerBetter")}</span></div>
                {isAdmin && <div className="metric-tile"><small>Log-loss</small><strong>{learned?.logLoss != null ? fmt.decimal(learned.logLoss, 3) : "—"}</strong><span>{t("performance.lowerBetter")}</span></div>}
              </div>}
            </section>
            <section className="card card--pad-lg reveal" style={{ "--i": 4 }} aria-labelledby="perf-league-title">
              <SectionHead eyebrow={t("performance.leagueEyebrow")} title={t("performance.leagueTitle")} id="perf-league-title" description={t("performance.leagueDesc")} />
              {leagues.length ? (
                <div className="league-list">
                  {leagues.map((l) => (
                    <div key={l.name} className="league-row">
                      <span className="league-row__name truncate">{l.name}<small>{l.hits}/{l.matches}</small></span>
                      <strong>{fmt.percent(l.accuracy)}</strong>
                      <ProbBar value={l.accuracy} />
                    </div>
                  ))}
                </div>
              ) : <p className="subtle small">{t("performance.leagueEmpty")}</p>}
            </section>
          </div> : <PremiumGate title={t("performance.gateTitle")}>{t("performance.gateText")}</PremiumGate>}
        </>
      )}

      {ms.isPremium && <section className="card card--pad reveal" style={{ "--i": 3 }} aria-label={t("performance.detailed")}>
        <div className="card-head" style={{ alignItems: "center" }}>
          <div className="tabs" role="tablist" aria-label={t("performance.recordView")}>
            <button type="button" role="tab" aria-selected={tab === "evaluation"} onClick={() => setTab("evaluation")}>{t("performance.evaluated")} <span className="count">{comparisonRows.length}</span></button>
            {isAdmin && <button type="button" role="tab" aria-selected={tab === "records"} onClick={() => setTab("records")}>{t("performance.records")} <span className="count">{hydrated ? records.length : "—"}</span></button>}
          </div>
          {isAdmin && tab === "records" && hydrated && <span className="subtle xs">{t("performance.splitCounts", { pre: preMatchCount, back: records.length - preMatchCount })}</span>}
        </div>

        {tab === "evaluation" ? (
          comparisonRows.length ? (
            <div className="table-wrap">
              <table className="table" style={{ minWidth: 900 }}>
                <thead><tr><th>{t("performance.thDate")}</th><th>{t("performance.thMatch")}</th><th>{t("performance.thActual")}</th><th>{t("performance.thNew1x2")}</th><th>{t("performance.thMain")}</th><th>{t("performance.thRisk")}</th></tr></thead>
                <tbody>
                  {pageOf(comparisonRows).map((row) => {
                    const actual = t(Number(row.result.homeGoals) > Number(row.result.awayGoals) ? "common.home_side" : Number(row.result.homeGoals) < Number(row.result.awayGoals) ? "common.away_side" : "common.draw");
                    return (
                      <tr key={row.matchId}>
                        <td><div className="strong small">{fmt.date(row.date, { day: "numeric", month: "short", year: "numeric" })}</div><div className="subtle xs">{row.competition}</div></td>
                        <td><div className="strong small">{row.home} – {row.away}</div><div className="subtle xs">{row.result.homeGoals} – {row.result.awayGoals}</div></td>
                        <td>{actual}</td>
                        <td className="text-blue">{predictionLabel(L, row.learnedProbs)}</td>
                        <td>{pickCell(L, row.learnedMain, row)}</td>
                        <td>{pickCell(L, row.learnedRisk, row)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <TablePager page={page} pageSize={PAGE_SIZE} total={comparisonRows.length} onPage={setPage} label={t("performance.matches")} />
            </div>
          ) : (
            <EmptyState icon="chart" title={hydrated ? t("performance.noEval") : t("common.loading")} actions={filtered ? <button type="button" className="btn btn--sm" onClick={clear}>{t("performance.clearFilters")}</button> : null}>
              {hydrated ? t("performance.noEvalText") : t("performance.preparing")}
            </EmptyState>
          )
        ) : displayRecords.length ? (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 800 }}>
              <thead><tr><th>{t("performance.thDate")}</th><th>{t("performance.thMatch")}</th><th>{t("performance.thMainNew")}</th><th>{t("performance.thRiskNew")}</th></tr></thead>
              <tbody>
                {pageOf(displayRecords).map((r) => {
                  const cell = (key) => {
                    const pick = r.forecast?.[key], hit = r.result ? evaluateMarket(pick?.market, r, r.result) : null;
                    return (
                      <div className="pick-cell">
                        <b>{pick?.market ? L.market(pick.market, r) : "—"}</b>
                        {pick && <span>{t("performance.modelProb", { pct: fmt.percent(Number(pick.p || 0)) })}</span>}
                        {hitBadge(L, hit, !r.result)}
                      </div>
                    );
                  };
                  return (
                    <tr key={r.matchId}>
                      <td>
                        <div className="strong small">{fmt.date(r.date, { day: "numeric", month: "short", year: "numeric" })}</div>
                        <div className="subtle xs">{r.competition || t("performance.noComp")}</div>
                        <span className={`badge ${r.predictionType === "backtest" ? "badge--warning" : "badge--info"}`} style={{ marginTop: 6 }}>{r.predictionType === "backtest" ? t("performance.backtestShort") : t("performance.prematchShort")}</span>
                      </td>
                      <td>
                        <NextLink href={`/analysis?id=${encodeURIComponent(String(r.matchId))}`} className="match-cell">
                          <TeamCrest name={r.home} size={28} appearance="tile" /><span>{r.home}</span><em>vs</em><TeamCrest name={r.away} size={28} appearance="tile" /><span>{r.away}</span>
                        </NextLink>
                        <div className="subtle xs" style={{ marginTop: 4 }}>{r.result ? t("performance.scoreLine", { h: r.result.homeGoals, a: r.result.awayGoals }) : t("performance.awaitingScore")}</div>
                      </td>
                      <td>{cell("main")}</td>
                      <td>{cell("risk")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TablePager page={page} pageSize={PAGE_SIZE} total={displayRecords.length} onPage={setPage} label={t("performance.records_lower")} />
          </div>
        ) : (
          <EmptyState icon="layers" title={t("performance.noPredictions")}>
            {all.length ? t("performance.noPredFiltered") : hydrated ? t("performance.noPredData") : t("performance.loadingData")}
          </EmptyState>
        )}
      </section>}
      <p className="subtle xs">{t("performance.footnote")}</p>
    </div>
  );
}
