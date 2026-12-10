"use client";

import NextLink from "next/link";
import { useMemo } from "react";
import { backfillCompletedForecasts, getAllMatches } from "@/lib/football";
import { compareCompletedModels } from "@/lib/model-comparison";
import { useFootballStore } from "@/components/store";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState, Stat } from "@/components/ui";
import { useI18n } from "@/components/i18n";

// [model key, catalog key (full label), css class, catalog key (short label)]
const MODELS = [["active", "modelOld", "text-green", "modelOld"], ["learned", "modelNew", "text-blue", "modelNewShort"], ["hybrid", "modelHybrid", "text-violet", "modelHybrid"]];
const competitionKey = (value) => String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("tr").replace(/[^a-z0-9]/g, "");
const winnerNames = { active: "winOld", learned: "winNew", hybrid: "winHybrid" };

export function AdminPerformance() {
  const { fixtures, forecasts, results, hydrated } = useFootballStore();
  const { t, fmt, rich, message, market: localizeMarket } = useI18n();
  const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : fmt.percent0(v));
  const dec = (v) => (v == null || !Number.isFinite(v) ? "—" : fmt.decimal(v, 3));
  // Same record preparation as the Tahmin performansı page; model functions are only called, never changed.
  const all = useMemo(() => {
    const matchById = new Map(getAllMatches(fixtures, results).map((m) => [String(m.id), m]));
    return backfillCompletedForecasts(fixtures, results, forecasts).forecasts
      .filter((f) => f.forecast?.main || f.forecast?.risk)
      .map((f) => {
        const result = results.find((r) => String(r.matchId) === String(f.matchId)) || null;
        const match = matchById.get(String(f.matchId));
        return { ...match, ...f, result, competition: String(f.competition || "").trim() || String(result?.competition || "").trim() || match?.competition || "", date: f.date || result?.date || match?.date || match?.kickoff?.slice(0, 10) || "", home: match?.home || f.home || result?.home || "", away: match?.away || f.away || result?.away || "" };
      });
  }, [fixtures, forecasts, results]);
  const overall = useMemo(() => (hydrated ? compareCompletedModels(all, results, {}) : null), [hydrated, all, results]);
  const byLeague = useMemo(() => {
    if (!hydrated || !overall || overall.unavailable) return [];
    const names = new Map();
    for (const row of overall.rows) if (!names.has(competitionKey(row.competition))) names.set(competitionKey(row.competition), row.competition);
    return [...names.values()].map((competition) => ({ competition, report: compareCompletedModels(all, results, { competition }) })).filter((x) => x.report.evaluationMatches > 0).sort((a, b) => b.report.evaluationMatches - a.report.evaluationMatches);
  }, [hydrated, overall, all, results]);

  if (!hydrated) return <div className="grid-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: "var(--r-lg)" }} />)}</div>;
  const preMatch = all.filter((r) => r.predictionType !== "backtest");
  const scored = all.filter((r) => r.result);

  return (
    <div className="stack stack-lg">
      <div className="grid-4" style={{ "--gap": "12px" }}>
        <div className="card reveal"><Stat icon="layers" label={t("admin.predRecords")} value={all.length} hint={t("admin.settledN", { n: scored.length })} /></div>
        <div className="card reveal" style={{ "--i": 1 }}><Stat icon="clock" tone="blue" label={t("admin.prematch")} value={preMatch.length} hint={t("admin.prematchHint")} /></div>
        <div className="card reveal" style={{ "--i": 2 }}><Stat icon="refresh" tone="amber" label={t("admin.backtest")} value={all.length - preMatch.length} hint={t("admin.backtestHint")} /></div>
        <div className="card reveal" style={{ "--i": 3 }}><Stat icon="target" tone="mint" label={t("admin.evaluated")} value={overall?.evaluationMatches ?? 0} hint={t("admin.trainingN", { n: overall?.trainingMatches ?? 0 })} /></div>
      </div>

      <Alert tone="info">{rich("admin.perfInfo", { b: (x) => <strong>{x}</strong>, link: (x) => <NextLink href="/performance" className="link">{x}</NextLink> })}</Alert>

      {!overall || overall.unavailable ? (
        <div className="card"><EmptyState icon="chart" title={t("admin.noCompare")}>{overall?.unavailable ? message(overall.unavailable) : t("admin.noModelData")}</EmptyState></div>
      ) : !overall.evaluationMatches ? (
        <div className="card"><EmptyState icon="chart" title={t("admin.noEval")}>{t("admin.noEvalText")}</EmptyState></div>
      ) : (
        <>
          <section className="card card--pad reveal" style={{ "--i": 2 }} aria-labelledby="model-table-title">
            <div className="card-head">
              <div><span className="eyebrow">{t("admin.byModel")}</span><h2 id="model-table-title" className="h2">{t("admin.threeModels", { n: overall.evaluationMatches })}</h2><p>{t("admin.threeModelsText")}</p></div>
              {overall.score && <div className="score-box"><small>{t("admin.comparePoints")}</small><strong className="num" style={{ fontSize: "1.1rem" }}>{fmt.decimal(overall.score.points.active, 1)} – {fmt.decimal(overall.score.points.learned, 1)} – {fmt.decimal(overall.score.points.hybrid, 1)}</strong></div>}
            </div>
            <div className="table-wrap"><table className="table" style={{ minWidth: 820 }}>
              <thead><tr><th>{t("admin.thModel")}</th><th className="num">{t("admin.th1x2")}</th><th className="num">{t("admin.thBrier1x2")}</th><th className="num">{t("admin.thLogLoss")}</th><th className="num">{t("admin.thGoalBrier")}</th><th className="num">{t("admin.thMain")}</th><th className="num">{t("admin.thRisk")}</th></tr></thead>
              <tbody>{MODELS.map(([key, label, cls]) => {
                const m = overall.models[key];
                return (
                  <tr key={key}>
                    <td className={`strong ${cls}`}>{t(`admin.${label}`)}</td>
                    <td className="num">{m.hits}/{m.matches} · {pct(m.accuracy)}</td>
                    <td className="num">{dec(m.brier)}</td>
                    <td className="num">{dec(m.logLoss)}</td>
                    <td className="num">{dec(m.goals?.brier)}</td>
                    <td className="num">{m.main?.hits ?? 0}/{m.main?.matches ?? 0} · {pct(m.main?.accuracy)}</td>
                    <td className="num">{m.risk?.hits ?? 0}/{m.risk?.matches ?? 0} · {pct(m.risk?.accuracy)}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
            {overall.score && (
              <div className="row row--wrap" style={{ "--gap": "8px", marginTop: 14 }}>
                {[[t("admin.cat1x2"), "oneXtwo"], [t("admin.catGoals"), "goals"], [t("admin.thMain"), "main"], [t("admin.thRisk"), "risk"]].map(([label, key]) => (
                  <span key={key} className="badge badge--neutral">{label}: {(overall.score.categories[key] || []).map((w) => t(`admin.${winnerNames[w]}`)).join(" / ") || t("admin.noDataShort")}</span>
                ))}
              </div>
            )}
          </section>

          <section className="card card--pad reveal" style={{ "--i": 3 }} aria-labelledby="league-title">
            <div className="card-head"><div><span className="eyebrow">{t("admin.byLeague")}</span><h2 id="league-title" className="h2">{t("admin.leagueTitle")}</h2><p>{t("admin.leagueText")}</p></div></div>
            <div className="table-wrap"><table className="table" style={{ minWidth: 820 }}>
              <thead><tr><th>{t("admin.competition")}</th><th className="num">{t("admin.matches")}</th><th className="num">{t("admin.th1x2New")}</th><th className="num">{t("admin.thBrierNew")}</th><th className="num">{t("admin.thMain")}</th><th className="num">{t("admin.thRisk")}</th><th className="num">{t("admin.th1x2OldHybrid")}</th></tr></thead>
              <tbody>{byLeague.map(({ competition, report }) => {
                const l = report.models.learned;
                return (
                  <tr key={competition}>
                    <td className="strong" style={{ fontWeight: 600 }}>{competition}</td>
                    <td className="num">{report.evaluationMatches}{report.evaluationMatches < 10 && <span className="badge badge--warning" style={{ marginLeft: 6 }}>{t("admin.fewSamples")}</span>}</td>
                    <td className="num">{pct(l.accuracy)}</td>
                    <td className="num">{dec(l.brier)}</td>
                    <td className="num">{l.main?.hits ?? 0}/{l.main?.matches ?? 0} · {pct(l.main?.accuracy)}</td>
                    <td className="num">{l.risk?.hits ?? 0}/{l.risk?.matches ?? 0} · {pct(l.risk?.accuracy)}</td>
                    <td className="num subtle">{pct(report.models.active.accuracy)} / {pct(report.models.hybrid.accuracy)}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          </section>

          <section className="card card--pad reveal" style={{ "--i": 4 }} aria-labelledby="market-title">
            <div className="card-head"><div><span className="eyebrow">{t("admin.byMarket")}</span><h2 id="market-title" className="h2">{t("admin.goalMarkets")}</h2><p>{t("admin.goalMarketsText")}</p></div></div>
            <div className="table-wrap"><table className="table" style={{ minWidth: 900 }}>
              <thead><tr><th>{t("admin.thMarket")}</th>{MODELS.map(([key, , , short]) => <th key={key} className="num" colSpan={2}>{t("admin.hitBrier", { model: t(`admin.${short}`) })}</th>)}</tr></thead>
              <tbody>{(overall.goalMarkets || []).map((market) => (
                <tr key={market.id}>
                  <td className="strong" style={{ fontWeight: 600 }}>{localizeMarket(market.label)}</td>
                  {MODELS.map(([key, , cls]) => [
                    <td key={`${key}-a`} className={`num ${cls}`}>{market[key].hits}/{market[key].matches} · {pct(market[key].accuracy)}</td>,
                    <td key={`${key}-b`} className="num">{dec(market[key].brier)}</td>,
                  ])}
                </tr>
              ))}</tbody>
            </table></div>
          </section>
        </>
      )}
      <p className="subtle xs"><Icon name="info" size={13} /> {t("admin.perfFoot")}</p>
    </div>
  );
}
