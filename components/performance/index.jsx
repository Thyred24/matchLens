"use client";

import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";
import { backfillCompletedForecasts, competitionNames, evaluateMarket, formatDate, getAllMatches } from "@/lib/football";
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
const outcomeNames = { MS1: "Ev sahibi", Beraberlik: "Beraberlik", MS2: "Deplasman" };

function predictionLabel(probabilities) {
  if (!probabilities?.length) return "—";
  const index = probabilities.indexOf(Math.max(...probabilities));
  const key = ["MS1", "Beraberlik", "MS2"][index];
  return `${outcomeNames[key]} · %${Math.round(probabilities[index] * 100)}`;
}

function hitBadge(hit, waiting) {
  if (waiting) return <span className="badge badge--neutral">Skor bekleniyor</span>;
  if (hit === null || hit === undefined) return <span className="badge badge--neutral">Puanlanamadı</span>;
  return hit ? <span className="badge badge--success">Tuttu</span> : <span className="badge badge--danger">Tutmadı</span>;
}

function pickCell(pick) {
  return pick ? (
    <div className="pick-cell">
      <b>{pick.market}</b>
      <span>Olasılık %{(Number(pick.p || 0) * 100).toFixed(1)}</span>
      {pick.confidence === "cautious" && <span className="text-amber">Sınırlı analiz</span>}
      {hitBadge(pick.hit)}
    </div>
  ) : <span className="subtle xs">Alternatif bulunamadı</span>;
}

export default function PerformancePage() {
  const { fixtures, forecasts, results, hydrated } = useFootballStore();
  const ms = useMembership();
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
  const period = periodDates.length ? `${formatDate(periodDates[0], { day: "numeric", month: "short", year: "numeric" })} – ${formatDate(periodDates.at(-1), { day: "numeric", month: "short", year: "numeric" })}` : "—";
  const marketSummary = market === "all" ? null : (() => { const rated = comparisonRows.filter((r) => r.learnedMain?.hit === true || r.learnedMain?.hit === false); const hits = rated.filter((r) => r.learnedMain.hit).length; return { rated: rated.length, hits, rate: rated.length ? hits / rated.length : null }; })();
  const exportCsv = () => downloadCsv(`matchlens-performans-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Tarih", "Turnuva", "Ev sahibi", "Deplasman", "Skor", "Kayıt türü", "Muhtemel tahmin", "Olasılık", "Sonuç", "Zor alternatif", "Olasılık", "Sonuç"],
    ...comparisonRows.map((row) => [row.date, row.competition, row.home, row.away, `${row.result.homeGoals}-${row.result.awayGoals}`, typeById.get(String(row.matchId)) === "backtest" ? "Geriye dönük" : "Maç önü", row.learnedMain?.market || "", row.learnedMain ? (row.learnedMain.p * 100).toFixed(1) : "", row.learnedMain?.hit == null ? "Puanlanamadı" : row.learnedMain.hit ? "Tuttu" : "Tutmadı", row.learnedRisk?.market || "", row.learnedRisk ? (row.learnedRisk.p * 100).toFixed(1) : "", row.learnedRisk?.hit == null ? "Puanlanamadı" : row.learnedRisk.hit ? "Tuttu" : "Tutmadı"]),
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
  const recentHits = chronological.slice(-40).map((row) => ({ hit: row.learnedMain?.hit ?? null, title: `${row.home} – ${row.away} · ${row.learnedMain?.market || "—"}` }));
  const leagues = (() => {
    const map = new Map();
    for (const row of comparisonRows) {
      const hit = row.learnedMain?.hit;
      if (hit !== true && hit !== false) continue;
      const g = map.get(row.competition) || { name: row.competition || "Diğer", hits: 0, matches: 0 };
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
        eyebrow="Tahmin performansı"
        title="Seçilen model:"
        accent="yeni sistem"
        description="Ana tahmin ve zor alternatif aynı yeni model tarafından üretilir. Başarı oranlarını her zaman örnek sayısıyla birlikte okuyun."
        loading={!comparison}
        stats={learned ? [
          { label: "Değerlendirilen maç", value: comparison.evaluationMatches, icon: "layers", hint: `${comparison.trainingMatches} eğitim maçı` },
          { label: "Muhtemel tahmin", value: (learned.main.accuracy || 0) * 100, decimals: 1, prefix: "%", icon: "target", tone: "brand", hint: `${learned.main.hits}/${learned.main.matches} isabet` },
          { label: "Brier skoru", value: learned.brier, decimals: 3, icon: "activity", hint: "Düşük olması iyi" },
          { label: "Kapsanan dönem", text: period, icon: "calendar", hint: `Log-loss ${learned.logLoss?.toFixed(3)}` },
        ] : comparison ? [{ label: "Değerlendirilen maç", text: "—", icon: "layers" }] : null}
      />

      <Alert tone="neutral">Karşılaştırma dönemi sona erdi. Yeni sistem aktif tahmin modeli olarak kullanılıyor; eski ve hibrit model kodları gerektiğinde yeniden değerlendirmek için projede korunuyor.</Alert>

      {ms.isPremium ? <div className="toolbar reveal" style={{ "--i": 1 }}>
        <div className="field"><label htmlFor="perf-from">Başlangıç tarihi</label><input id="perf-from" className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="field"><label htmlFor="perf-to">Bitiş tarihi</label><input id="perf-to" className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="field field--grow">
          <label htmlFor="perf-competition">Lig / turnuva</label>
          <div className="select-wrap">
            <select id="perf-competition" className="select" value={competition} onChange={(e) => setCompetition(e.target.value)}>
              <option value="all">Tüm ligler ve turnuvalar</option>
              {options.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="perf-market">Pazar</label>
          <div className="select-wrap">
            <select id="perf-market" className="select" value={market} onChange={(e) => setMarket(e.target.value)}>
              <option value="all">Tüm pazarlar</option>
              {MARKET_FAMILIES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
        </div>
        <div className="toolbar__end">
          <button type="button" className="btn btn--ghost" onClick={clear} disabled={!filtered}><Icon name="refresh" /> Temizle</button>
          <button type="button" className="btn" onClick={exportCsv} disabled={!comparisonRows.length}><Icon name="download" /> CSV rapor</button>
        </div>
      </div> : null}

      {!comparison ? (
        <div className="grid-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 240, borderRadius: 22 }} />)}</div>
      ) : comparison.unavailable ? (
        <Alert tone="warning">{comparison.unavailable}</Alert>
      ) : (
        <>
          <section className="card reveal" style={{ "--i": 2 }} aria-labelledby="perf-model-title">
            <div style={{ padding: "22px 24px 0" }}>
              <SectionHead eyebrow="Seçili modelin performansı" title="Yeni sistem · geçmiş maçlar" id="perf-model-title" description={`${comparison.trainingMatches} eğitim maçı · ${comparison.evaluationMatches} değerlendirilen maç`} action={<span className="badge badge--success badge--dot">Aktif model</span>} />
            </div>
            <div className="perf-hero">
              <div className="perf-gauge">
                <Ring value={learned?.main?.accuracy} size={150} stroke={12} label="isabet" />
                <h3>Muhtemel tahmin</h3>
                <span className="perf-gauge__count">{learned?.main?.hits ?? 0} / {learned?.main?.matches ?? 0}</span>
                <p>Yeni modelin ana pazar seçimi.{learned?.main?.cautious > 0 ? ` ${learned.main.cautious} tahmin temkinli analiz.` : ""}</p>
              </div>
              <div className="perf-gauge">
                <Ring value={learned?.risk?.accuracy} size={150} stroke={12} tone="amber" label="isabet" />
                <h3>Zor alternatif</h3>
                <span className="perf-gauge__count">{learned?.risk?.hits ?? 0} / {learned?.risk?.matches ?? 0}</span>
                <p>Ana tahmini destekleyen daha zor seçenek.{learned?.risk?.cautious > 0 ? ` ${learned.risk.cautious} tahmin temkinli analiz.` : ""}</p>
              </div>
              <div className="perf-gauge">
                <Ring value={learned?.matches ? learned.accuracy : null} size={150} stroke={12} tone="blue" label="doğru sonuç" />
                <h3>Maç sonucu (1X2)</h3>
                <span className="perf-gauge__count">{learned?.hits ?? 0} / {learned?.matches ?? 0}</span>
                <p>En yüksek olasılıklı sonucun gerçekleşme oranı.</p>
              </div>
            </div>
          </section>

          <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="perf-split-title">
            <SectionHead eyebrow="Kayıt türü" title="Maç önü kayıtlar ve geriye dönük test" id="perf-split-title" description={`Muhtemel tahmin isabeti · kapsanan dönem: ${period}. Maç önü kayıtlar skor gelmeden saklanan tahminlerdir; geriye dönük test, model kurulmadan önce oynanmış maçlarda aynı yöntemin denenmesidir.`} />
            <div className="split-cards">
              {[["Maç önü kaydedilen", prematch, "info"], ["Geriye dönük test", backtest, "warning"]].map(([title, x, tone]) => (
                <div key={title} className="split-card">
                  <span className={`badge badge--${tone}`}>{title}</span>
                  <strong className="split-card__rate">{x.rate == null ? "—" : `%${(x.rate * 100).toFixed(1)}`}</strong>
                  <span className="split-card__n">{x.hits} / {x.rated} isabet · {x.matches} maç</span>
                  <span className="subtle xs">{x.from ? `${formatDate(x.from, { day: "numeric", month: "short" })} – ${formatDate(x.to, { day: "numeric", month: "short", year: "numeric" })}` : "Henüz kayıt yok"}</span>
                  {x.rated > 0 && x.rated < 30 && <span className="text-amber xs">Örnek sayısı az; oranı temkinli okuyun.</span>}
                </div>
              ))}
            </div>
          </section>

          {ms.isPremium && marketSummary && <Alert tone="info">{market} pazarında muhtemel tahmin: {marketSummary.hits}/{marketSummary.rated} isabet{marketSummary.rate != null ? ` · %${(marketSummary.rate * 100).toFixed(1)}` : ""}.</Alert>}

          {ms.isPremium ? <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
            <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="perf-recent-title">
              <SectionHead eyebrow="Zaman çizelgesi" title={`Son ${recentHits.length} muhtemel tahmin`} id="perf-recent-title" description="Soldan sağa eskiden yeniye. Yeşil tuttu, kırmızı tutmadı." />
              {recentHits.length ? <HitStrip items={recentHits} /> : <p className="subtle small">Bu filtrelerde değerlendirilmiş maç yok.</p>}
              {recentHits.length > 0 && <div className="metric-tiles" style={{ marginTop: 18 }}>
                <div className="metric-tile"><small>Bu aralıkta isabet</small><strong>{recentHits.filter((x) => x.hit === true).length} / {recentHits.filter((x) => x.hit != null).length}</strong></div>
                <div className="metric-tile"><small>Brier skoru</small><strong>{learned?.brier?.toFixed(3) ?? "—"}</strong><span>Düşük olması iyi</span></div>
                <div className="metric-tile"><small>Log-loss</small><strong>{learned?.logLoss?.toFixed(3) ?? "—"}</strong><span>Düşük olması iyi</span></div>
              </div>}
            </section>
            <section className="card card--pad-lg reveal" style={{ "--i": 4 }} aria-labelledby="perf-league-title">
              <SectionHead eyebrow="Lig kırılımı" title="Turnuvaya göre isabet" id="perf-league-title" description="Muhtemel tahmin · en az 3 değerlendirilmiş maç." />
              {leagues.length ? (
                <div className="league-list">
                  {leagues.map((l) => (
                    <div key={l.name} className="league-row">
                      <span className="league-row__name truncate">{l.name}<small>{l.hits}/{l.matches}</small></span>
                      <strong>%{(l.accuracy * 100).toFixed(1)}</strong>
                      <ProbBar value={l.accuracy} />
                    </div>
                  ))}
                </div>
              ) : <p className="subtle small">Lig kırılımı için yeterli maç yok.</p>}
            </section>
          </div> : <PremiumGate title="Ayrıntılar Premium'da">Eski maçların tek tek listesi, lig / pazar / dönem filtreleri, lig kırılımı ve CSV raporları Premium üyelere açıktır. Genel başarı oranı, örnek sayısı ve kapsanan dönem herkese açık kalır.</PremiumGate>}
        </>
      )}

      {ms.isPremium && <section className="card card--pad reveal" style={{ "--i": 3 }} aria-label="Ayrıntılı kayıtlar">
        <div className="card-head" style={{ alignItems: "center" }}>
          <div className="tabs" role="tablist" aria-label="Kayıt görünümü">
            <button type="button" role="tab" aria-selected={tab === "evaluation"} onClick={() => setTab("evaluation")}>Değerlendirilen maçlar <span className="count">{comparisonRows.length}</span></button>
            <button type="button" role="tab" aria-selected={tab === "records"} onClick={() => setTab("records")}>Tahmin kayıtları <span className="count">{hydrated ? records.length : "—"}</span></button>
          </div>
          {tab === "records" && hydrated && <span className="subtle xs">{preMatchCount} maç önü · {records.length - preMatchCount} geriye dönük</span>}
        </div>

        {tab === "evaluation" ? (
          comparisonRows.length ? (
            <div className="table-wrap">
              <table className="table" style={{ minWidth: 900 }}>
                <thead><tr><th>Tarih / turnuva</th><th>Maç / skor</th><th>Gerçek sonuç</th><th>Yeni sistem 1X2</th><th>Muhtemel tahmin</th><th>Zor alternatif</th></tr></thead>
                <tbody>
                  {pageOf(comparisonRows).map((row) => {
                    const actual = Number(row.result.homeGoals) > Number(row.result.awayGoals) ? "Ev sahibi" : Number(row.result.homeGoals) < Number(row.result.awayGoals) ? "Deplasman" : "Beraberlik";
                    return (
                      <tr key={row.matchId}>
                        <td><div className="strong small">{formatDate(row.date, { day: "numeric", month: "short", year: "numeric" })}</div><div className="subtle xs">{row.competition}</div></td>
                        <td><div className="strong small">{row.home} – {row.away}</div><div className="subtle xs">{row.result.homeGoals} – {row.result.awayGoals}</div></td>
                        <td>{actual}</td>
                        <td className="text-blue">{predictionLabel(row.learnedProbs)}</td>
                        <td>{pickCell(row.learnedMain)}</td>
                        <td>{pickCell(row.learnedRisk)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <TablePager page={page} pageSize={PAGE_SIZE} total={comparisonRows.length} onPage={setPage} label="maç" />
            </div>
          ) : (
            <EmptyState icon="chart" title={hydrated ? "Değerlendirilecek maç yok" : "Yükleniyor…"} actions={filtered ? <button type="button" className="btn btn--sm" onClick={clear}>Filtreleri temizle</button> : null}>
              {hydrated ? "Bu filtrelerde karşılaştırılacak bitmiş maç bulunamadı." : "Performans hazırlanıyor…"}
            </EmptyState>
          )
        ) : displayRecords.length ? (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 800 }}>
              <thead><tr><th>Tarih / turnuva</th><th>Maç / skor</th><th>Muhtemel tahmin · yeni sistem</th><th>Zor alternatif · yeni sistem</th></tr></thead>
              <tbody>
                {pageOf(displayRecords).map((r) => {
                  const cell = (key) => {
                    const pick = r.forecast?.[key], hit = r.result ? evaluateMarket(pick?.market, r, r.result) : null;
                    return (
                      <div className="pick-cell">
                        <b>{pick?.market || "—"}</b>
                        {pick && <span>Model olasılığı {(Number(pick.p || 0) * 100).toFixed(1)}%</span>}
                        {hitBadge(hit, !r.result)}
                      </div>
                    );
                  };
                  return (
                    <tr key={r.matchId}>
                      <td>
                        <div className="strong small">{formatDate(r.date, { day: "numeric", month: "short", year: "numeric" })}</div>
                        <div className="subtle xs">{r.competition || "Turnuva belirtilmemiş"}</div>
                        <span className={`badge ${r.predictionType === "backtest" ? "badge--warning" : "badge--info"}`} style={{ marginTop: 6 }}>{r.predictionType === "backtest" ? "Geriye dönük" : "Maç önü"}</span>
                      </td>
                      <td>
                        <NextLink href={`/analysis?id=${encodeURIComponent(String(r.matchId))}`} className="match-cell">
                          <TeamCrest name={r.home} size={28} appearance="tile" /><span>{r.home}</span><em>vs</em><TeamCrest name={r.away} size={28} appearance="tile" /><span>{r.away}</span>
                        </NextLink>
                        <div className="subtle xs" style={{ marginTop: 4 }}>{r.result ? `Skor ${r.result.homeGoals} – ${r.result.awayGoals}` : "Skor bekleniyor"}</div>
                      </td>
                      <td>{cell("main")}</td>
                      <td>{cell("risk")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TablePager page={page} pageSize={PAGE_SIZE} total={displayRecords.length} onPage={setPage} label="kayıt" />
          </div>
        ) : (
          <EmptyState icon="layers" title="Tahmin kaydı yok">
            {all.length ? "Seçtiğin filtrelerde eşleşen tahmin yok." : hydrated ? "Maç verileri yüklenemedi veya henüz tamamlanmış maç yok." : "Maç verileri yükleniyor…"}
          </EmptyState>
        )}
      </section>}
      <p className="subtle xs">Modellerin başarı yüzdesi yalnızca ilgili maçların sonuçlarını özetler; gelecekteki maç garantisi değildir. Olasılık skorlarında düşük değer daha iyidir.</p>
    </div>
  );
}
