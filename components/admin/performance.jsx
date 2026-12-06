"use client";

import NextLink from "next/link";
import { useMemo } from "react";
import { backfillCompletedForecasts, getAllMatches } from "@/lib/football";
import { compareCompletedModels } from "@/lib/model-comparison";
import { useFootballStore } from "@/components/store";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState, Stat } from "@/components/ui";

const MODELS = [["active", "Eski sistem", "text-green"], ["learned", "Yeni sistem (seçili)", "text-blue"], ["hybrid", "Hibrit", "text-violet"]];
const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : `%${Math.round(v * 100)}`);
const dec = (v) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(3));
const competitionKey = (value) => String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("tr").replace(/[^a-z0-9]/g, "");
const winnerNames = { active: "Eski", learned: "Yeni", hybrid: "Hibrit" };

export function AdminPerformance() {
  const { fixtures, forecasts, results, hydrated } = useFootballStore();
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

  if (!hydrated) return <div className="grid-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 22 }} />)}</div>;
  const preMatch = all.filter((r) => r.predictionType !== "backtest");
  const scored = all.filter((r) => r.result);

  return (
    <div className="stack stack-lg">
      <div className="grid-4" style={{ "--gap": "12px" }}>
        <div className="card reveal"><Stat icon="layers" label="Tahmin kaydı" value={all.length} hint={`${scored.length} sonuçlanmış`} /></div>
        <div className="card reveal" style={{ "--i": 1 }}><Stat icon="clock" tone="blue" label="Maç önü" value={preMatch.length} hint="Maçtan önce kaydedilen snapshot" /></div>
        <div className="card reveal" style={{ "--i": 2 }}><Stat icon="refresh" tone="amber" label="Geriye dönük" value={all.length - preMatch.length} hint="Sonradan üretilen test kaydı" /></div>
        <div className="card reveal" style={{ "--i": 3 }}><Stat icon="target" tone="mint" label="Değerlendirilen maç" value={overall?.evaluationMatches ?? 0} hint={`${overall?.trainingMatches ?? 0} eğitim maçı`} /></div>
      </div>

      <Alert tone="info">Kullanıcılara gösterilen model <strong>yeni sistemdir</strong>. Eski ve hibrit modeller yalnızca aynı maç örneklerinde karşılaştırma için hesaplanır. Bu ekran model kodunu veya Elo kayıtlarını değiştirmez. Veriler etkin kayıt alanından (bulut veya bu tarayıcı) okunur; <NextLink href="/performance" className="link">kullanıcı görünümü</NextLink>.</Alert>

      {!overall || overall.unavailable ? (
        <div className="card"><EmptyState icon="chart" title="Karşılaştırma yapılamıyor">{overall?.unavailable || "Model verisi hazırlanamadı."}</EmptyState></div>
      ) : !overall.evaluationMatches ? (
        <div className="card"><EmptyState icon="chart" title="Değerlendirilecek maç yok">Başlangıç tarihinden sonra sonuçlanmış ve tahmini bulunan maç olmadığında performans hesaplanamaz.</EmptyState></div>
      ) : (
        <>
          <section className="card card--pad reveal" style={{ "--i": 2 }} aria-labelledby="model-table-title">
            <div className="card-head">
              <div><span className="eyebrow">Model bazında</span><h2 id="model-table-title" className="h2">Aynı {overall.evaluationMatches} maçta üç model</h2><p>1X2 isabeti, olasılık kalitesi (Brier, log loss — düşük = iyi) ve seçim isabetleri.</p></div>
              {overall.score && <div className="score-box"><small>Karşılaştırma puanı (eski–yeni–hibrit)</small><strong className="num" style={{ fontSize: "1.1rem" }}>{overall.score.points.active.toFixed(1)} – {overall.score.points.learned.toFixed(1)} – {overall.score.points.hybrid.toFixed(1)}</strong></div>}
            </div>
            <div className="table-wrap"><table className="table" style={{ minWidth: 820 }}>
              <thead><tr><th>Model</th><th className="num">1X2 isabet</th><th className="num">Brier (1X2)</th><th className="num">Log loss</th><th className="num">Gol pazarı Brier</th><th className="num">Ana tahmin</th><th className="num">Zor alternatif</th></tr></thead>
              <tbody>{MODELS.map(([key, label, cls]) => {
                const m = overall.models[key];
                return (
                  <tr key={key}>
                    <td className={`strong ${cls}`}>{label}</td>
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
                {[["1X2 olasılıkları", "oneXtwo"], ["Gol bahisleri", "goals"], ["Ana tahmin", "main"], ["Zor alternatif", "risk"]].map(([label, key]) => (
                  <span key={key} className="badge badge--neutral">{label}: {(overall.score.categories[key] || []).map((w) => winnerNames[w]).join(" / ") || "Veri yok"}</span>
                ))}
              </div>
            )}
          </section>

          <section className="card card--pad reveal" style={{ "--i": 3 }} aria-labelledby="league-title">
            <div className="card-head"><div><span className="eyebrow">Lig bazında</span><h2 id="league-title" className="h2">Organizasyonlara göre yeni sistem</h2><p>Az örnekli liglerde oranlar hızlı değişir; örnek sayısını dikkate alın.</p></div></div>
            <div className="table-wrap"><table className="table" style={{ minWidth: 820 }}>
              <thead><tr><th>Organizasyon</th><th className="num">Maç</th><th className="num">1X2 isabet (yeni)</th><th className="num">Brier (yeni)</th><th className="num">Ana tahmin</th><th className="num">Zor alternatif</th><th className="num">1X2 isabet (eski / hibrit)</th></tr></thead>
              <tbody>{byLeague.map(({ competition, report }) => {
                const l = report.models.learned;
                return (
                  <tr key={competition}>
                    <td className="strong" style={{ fontWeight: 600 }}>{competition}</td>
                    <td className="num">{report.evaluationMatches}{report.evaluationMatches < 10 && <span className="badge badge--warning" style={{ marginLeft: 6 }}>az örnek</span>}</td>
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
            <div className="card-head"><div><span className="eyebrow">Pazar bazında</span><h2 id="market-title" className="h2">Gol pazarları</h2><p>Her satır aynı bitmiş maçları karşılaştırır. İsabet: %50 eşiğiyle verilen evet/hayır kararının doğruluğu.</p></div></div>
            <div className="table-wrap"><table className="table" style={{ minWidth: 900 }}>
              <thead><tr><th>Pazar</th>{MODELS.map(([key, label]) => <th key={key} className="num" colSpan={2}>{label.replace(" (seçili)", "")} · isabet / Brier</th>)}</tr></thead>
              <tbody>{(overall.goalMarkets || []).map((market) => (
                <tr key={market.id}>
                  <td className="strong" style={{ fontWeight: 600 }}>{market.label}</td>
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
      <p className="subtle xs"><Icon name="info" size={13} /> Başarı yüzdeleri yalnızca ilgili maçların sonuçlarını özetler; gelecekteki maçlar için garanti değildir.</p>
    </div>
  );
}
