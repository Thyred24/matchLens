"use client";

// Premium: Elo and form change over a chosen date range, a team comparison chart and a CSV report.
// Uses the existing ratingsBefore() calculation only; nothing here changes how Elo is computed.
import { useMemo, useState } from "react";
import { completedHistory, data, formatDate, localDate, outcome, ratingsBefore, teamKey } from "@/lib/football";
import { useFootballStore } from "@/components/store";
import { PremiumGate, useMembership } from "@/components/membership";
import { TeamPicker } from "@/components/favorite-team";
import { TeamCrest } from "@/components/team-crest";
import { FormDots, SectionHead } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { downloadCsv } from "@/lib/csv";

const COLORS = ["#0fa37f", "#3561f2", "#d98a0b"];
const nextDay = (d) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + 1); return localDate(x); };

function EloChart({ series, dates }) {
  if (!series.length || dates.length < 2) return <p className="subtle small">Grafik için seçili aralıkta en az iki maç günü gerekir.</p>;
  const W = 760, H = 260, P = { l: 44, r: 16, t: 14, b: 28 };
  const values = series.flatMap((s) => s.points.map((p) => p.elo));
  const min = Math.floor((Math.min(...values) - 8) / 10) * 10, max = Math.ceil((Math.max(...values) + 8) / 10) * 10;
  const x = (i) => P.l + (i / (dates.length - 1)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - min) / (max - min || 1)) * (H - P.t - P.b);
  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  const labelIdx = [0, Math.floor((dates.length - 1) / 2), dates.length - 1];
  return (
    <div className="elo-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Seçili takımların Elo değişimi">
        {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="elo-chart__grid" /><text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="elo-chart__tick">{Math.round(t)}</text></g>)}
        {labelIdx.map((i) => <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === dates.length - 1 ? "end" : "middle"} className="elo-chart__tick">{formatDate(dates[i], { day: "numeric", month: "short" })}</text>)}
        {series.map((s, si) => (
          <g key={s.team}>
            <path d={s.points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.elo).toFixed(1)}`).join(" ")} fill="none" stroke={COLORS[si]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className="elo-chart__line" />
            <circle cx={x(s.points.length - 1)} cy={y(s.points.at(-1).elo)} r="4" fill={COLORS[si]} />
          </g>
        ))}
      </svg>
      <div className="elo-chart__legend">
        {series.map((s, si) => <span key={s.team}><i style={{ background: COLORS[si] }} />{s.team} · <b>{Math.round(s.points.at(-1).elo)}</b> <em className={s.change >= 0 ? "text-green" : "text-red"}>{s.change >= 0 ? "+" : ""}{Math.round(s.change)}</em></span>)}
      </div>
    </div>
  );
}

export function EloRangeExplorer() {
  const ms = useMembership();
  const { results, hydrated } = useFootballStore();
  const [from, setFrom] = useState(data.asOf);
  const [to, setTo] = useState(localDate());
  const [teams, setTeams] = useState([]);
  const [adding, setAdding] = useState(false);
  const [sort, setSort] = useState("change-desc");
  const [showAll, setShowAll] = useState(false);

  const history = useMemo(() => completedHistory(results), [results]);
  const rows = useMemo(() => {
    if (!ms.isPremium || !hydrated || !from || !to || from > to) return [];
    const start = ratingsBefore(from, results), end = ratingsBefore(nextDay(to), results);
    const inRange = history.filter((m) => m.date >= from && m.date <= to);
    const byTeam = new Map();
    for (const m of inRange) for (const name of [m.home, m.away]) { const k = teamKey(name); if (!byTeam.has(k)) byTeam.set(k, { team: name, list: [] }); byTeam.get(k).list.push(m); }
    return [...byTeam.values()].map(({ team, list }) => {
      const k = teamKey(team), a = start.get(k) ?? 1500, b = end.get(k) ?? a;
      const res = list.map((m) => outcome(m, team));
      return { team, start: a, end: b, change: b - a, played: list.length, w: res.filter((r) => r.result === "W").length, d: res.filter((r) => r.result === "D").length, l: res.filter((r) => r.result === "L").length, gf: res.reduce((s, r) => s + r.gf, 0), ga: res.reduce((s, r) => s + r.ga, 0), form: res.slice(-5).map((r) => r.result) };
    });
  }, [ms.isPremium, hydrated, from, to, results, history]);
  const sorted = useMemo(() => {
    const copy = [...rows];
    const [key, dir] = sort.split("-");
    copy.sort((a, b) => (dir === "asc" ? 1 : -1) * ((a[key] ?? 0) - (b[key] ?? 0)) || a.team.localeCompare(b.team, "tr"));
    return copy;
  }, [rows, sort]);

  const chart = useMemo(() => {
    if (!teams.length || !from || !to || from > to) return { series: [], dates: [] };
    const dates = [...new Set([from, ...history.filter((m) => m.date > from && m.date <= to).map((m) => nextDay(m.date))])].filter((d) => d <= nextDay(to)).sort();
    const maps = dates.map((d) => ratingsBefore(d, results));
    const series = teams.map((team) => { const points = maps.map((map, i) => ({ date: dates[i], elo: map.get(teamKey(team)) ?? 1500 })); return { team, points, change: points.at(-1).elo - points[0].elo }; });
    return { series, dates };
  }, [teams, from, to, history, results]);

  if (!ms.isPremium) {
    return <PremiumGate title="Tarih aralığına göre Elo ve form">İki tarih arasında hangi takımın ne kadar yükseldiğini, form değişimini ve takım karşılaştırma grafiğini Premium ile inceleyebilir, CSV raporu alabilirsin.</PremiumGate>;
  }

  const exportCsv = () => downloadCsv(`matchlens-elo-${from}-${to}.csv`, [["Takım", `Elo ${from}`, `Elo ${to}`, "Değişim", "Maç", "G", "B", "M", "Atılan", "Yenilen"], ...sorted.map((r) => [r.team, Math.round(r.start), Math.round(r.end), Math.round(r.change), r.played, r.w, r.d, r.l, r.gf, r.ga])]);
  const sortBtn = (key, label) => <button type="button" className="th-sort" onClick={() => setSort(sort === `${key}-desc` ? `${key}-asc` : `${key}-desc`)} aria-label={`${label} sırala`}>{label}{sort.startsWith(key) ? (sort.endsWith("desc") ? " ↓" : " ↑") : ""}</button>;

  return (
    <section className="card card--pad-lg reveal" aria-labelledby="range-title">
      <SectionHead eyebrow="Premium · Analiz" title="Tarih aralığına göre Elo ve form" id="range-title" description="Seçili tarihler arasında oynanan maçlara göre Elo değişimi, galibiyet-beraberlik-mağlubiyet ve gol dengesi." action={<button type="button" className="btn btn--sm" onClick={exportCsv} disabled={!sorted.length}><Icon name="download" /> CSV rapor</button>} />
      <div className="row row--wrap" style={{ "--gap": "12px", alignItems: "flex-end", marginBottom: 16 }}>
        <div className="field"><label htmlFor="rg-from">Başlangıç</label><input id="rg-from" type="date" className="input" min={data.asOf} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="field"><label htmlFor="rg-to">Bitiş</label><input id="rg-to" type="date" className="input" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <span className="subtle xs">{sorted.length} takım · {history.filter((m) => m.date >= from && m.date <= to).length} maç</span>
      </div>

      <div className="compare-box">
        <div className="row row--between row--wrap" style={{ marginBottom: 12 }}>
          <div>
            <h3 className="h3">Karşılaştırma grafiği</h3>
            <p className="subtle xs">En fazla 3 takım seç.</p>
          </div>
          <div className="row row--wrap" style={{ "--gap": "8px" }}>
            {teams.map((t, i) => <span key={t} className="team-chip" style={{ "--c": COLORS[i] }}><TeamCrest name={t} size={20} appearance="tile" />{t}<button type="button" aria-label={`${t} çıkar`} onClick={() => setTeams(teams.filter((x) => x !== t))}><Icon name="close" /></button></span>)}
            {teams.length < 3 && <button type="button" className="btn btn--sm" onClick={() => setAdding((v) => !v)}><Icon name="plus" /> Takım ekle</button>}
          </div>
        </div>
        {adding && teams.length < 3 && <div style={{ marginBottom: 12 }}><TeamPicker value="" exclude={teams} id="cmp-team" onChange={(t) => { setTeams([...teams, t]); setAdding(false); }} /></div>}
        {teams.length ? <EloChart series={chart.series} dates={chart.dates} /> : <p className="subtle small">Grafiği görmek için takım ekle (ör. aynı ligden üç rakip).</p>}
      </div>

      {sorted.length ? (
        <div className="table-wrap" style={{ marginTop: 18 }}>
          <table className="table" style={{ minWidth: 760 }}>
            <thead><tr><th>Takım</th><th>{sortBtn("start", "Başlangıç")}</th><th>{sortBtn("end", "Bitiş")}</th><th>{sortBtn("change", "Değişim")}</th><th>{sortBtn("played", "Maç")}</th><th>G-B-M</th><th>Gol</th><th>Form</th></tr></thead>
            <tbody>
              {sorted.slice(0, showAll ? 300 : 15).map((r) => (
                <tr key={r.team}>
                  <td><button type="button" className="team-cell" onClick={() => teams.length < 3 && !teams.includes(r.team) && setTeams([...teams, r.team])} title="Grafiğe ekle"><TeamCrest name={r.team} size={26} appearance="tile" /><span className="truncate">{r.team}</span></button></td>
                  <td className="num">{Math.round(r.start)}</td>
                  <td className="num strong">{Math.round(r.end)}</td>
                  <td><span className={`movement ${r.change > 0.5 ? "movement--up" : r.change < -0.5 ? "movement--down" : "movement--same"}`}>{r.change > 0 ? "+" : ""}{Math.round(r.change)}</span></td>
                  <td className="num">{r.played}</td>
                  <td className="num">{r.w}-{r.d}-{r.l}</td>
                  <td className="num">{r.gf}:{r.ga}</td>
                  <td><FormDots size="sm" results={r.form} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {sorted.length > 15 && <div className="row" style={{ justifyContent: "center", marginTop: 12 }}><button type="button" className="btn btn--sm" onClick={() => setShowAll((v) => !v)}>{showAll ? "Daha az göster" : `Tüm ${sorted.length} takımı göster`}</button></div>}
        </div>
      ) : <p className="subtle small" style={{ marginTop: 16 }}>{from > to ? "Başlangıç tarihi bitişten sonra olamaz." : "Bu aralıkta oynanmış maç yok."}</p>}
    </section>
  );
}
