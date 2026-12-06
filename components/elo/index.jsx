"use client";

import { useEffect, useMemo, useState } from "react";
import { canonicalTeamName, data, formatDate, ratingsBefore, teamKey } from "@/lib/football";
import { useFootballStore } from "@/components/store";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";
import { EmptyState, PageHead, ProbBar } from "@/components/ui";
import { CountUp } from "@/components/landing/motion";
import { formatElo } from "@/lib/ui-format";
import { EloRangeExplorer } from "@/components/elo/range-explorer";

const PAGE = 50;

function Movement({ change, previousRank }) {
  if (previousRank == null) return <span className="badge badge--info">Yeni Elo</span>;
  if (change > 0) return <span className="movement movement--up" title={`Başlangıçta ${previousRank}. sıradaydı`}>▲ {change} sıra</span>;
  if (change < 0) return <span className="movement movement--down" title={`Başlangıçta ${previousRank}. sıradaydı`}>▼ {Math.abs(change)} sıra</span>;
  return <span className="movement movement--same">— {previousRank}. sırada</span>;
}

export default function EloPage() {
  const { fixtures, results, hydrated } = useFootballStore();
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [sort, setSort] = useState("elo-desc");
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    const team = new URLSearchParams(window.location.search).get("team");
    if (team) setQuery(team);
  }, []);
  useEffect(() => setLimit(PAGE), [query, country, sort]);

  const rankings = useMemo(() => {
    const uniqueTeams = new Map(data.ratings.map((row) => [teamKey(row.team), row]));
    const baseline = [...uniqueTeams.values()].sort((a, b) => Number(b.elo) - Number(a.elo) || a.team.localeCompare(b.team, "tr"));
    const startingRank = new Map(baseline.map((r, i) => [teamKey(r.team), i + 1]));
    const current = ratingsBefore("9999-12-31", results);
    for (const match of [...fixtures, ...results])
      for (const name of [match.home, match.away]) {
        const key = teamKey(name);
        if (name && !uniqueTeams.has(key)) uniqueTeams.set(key, { team: canonicalTeamName(name), country: "Yeni katılan", elo: 1500, matches: 0 });
      }
    const played = new Map([...uniqueTeams].map(([key, row]) => [key, Number(row.matches) || 0]));
    for (const match of results) {
      if (match.date < data.asOf) continue;
      const home = teamKey(match.home), away = teamKey(match.away);
      if (played.has(home)) played.set(home, played.get(home) + 1);
      if (played.has(away)) played.set(away, played.get(away) + 1);
    }
    const rows = [...uniqueTeams.values()].map((r) => ({
      ...r,
      elo: current.get(teamKey(r.team)) ?? (Number(r.elo) || 1500),
      matches: played.get(teamKey(r.team)) ?? (Number(r.matches) || 0),
      previousRank: startingRank.get(teamKey(r.team)) ?? null,
    }));
    rows.sort((a, b) => b.elo - a.elo || a.team.localeCompare(b.team, "tr"));
    return rows.map((r, i) => ({ ...r, rank: i + 1, rankChange: r.previousRank == null ? 0 : r.previousRank - (i + 1) }));
  }, [fixtures, results]);

  const countries = useMemo(() => [...new Set(rankings.map((r) => r.country).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [rankings]);
  const movers = { up: rankings.filter((r) => r.rankChange > 0).length, down: rankings.filter((r) => r.rankChange < 0).length };
  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr");
    const rows = rankings.filter((r) => (country === "all" || r.country === country) && (!q || r.team.toLocaleLowerCase("tr").includes(q) || String(r.country || "").toLocaleLowerCase("tr").includes(q)));
    if (sort === "elo-asc") rows.sort((a, b) => a.elo - b.elo || a.team.localeCompare(b.team, "tr"));
    else if (sort === "name") rows.sort((a, b) => a.team.localeCompare(b.team, "tr"));
    return rows;
  }, [rankings, query, country, sort]);
  const maxElo = rankings[0]?.elo || 1800, minElo = (rankings.at(-1)?.elo || 1200) - 20;
  const shown = visible.slice(0, limit);
  const topThree = rankings.slice(0, 3);

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow="Takım güç sıralaması"
        title="Elo"
        accent="sıralaması"
        description="Kayıtlı maç skorları geldikçe Elo ve sıralama burada güncellenir. Sıra değişimi başlangıç Elo listesine göre hesaplanır."
        actions={<span className="badge badge--info badge--dot">Güncel · {hydrated ? rankings.length : "—"} takım</span>}
        loading={!hydrated}
        stats={hydrated ? [
          { label: "Listedeki takım", value: rankings.length, icon: "users", hint: `Başlangıç: ${formatDate(data.asOf, { day: "numeric", month: "long", year: "numeric" })}` },
          { label: "Ortalama Elo", value: Math.round(rankings.reduce((s, r) => s + r.elo, 0) / (rankings.length || 1)), icon: "bars", tone: "brand", hint: "Tüm takımlar" },
          { label: "Yükselen", value: movers.up, icon: "trendUp", tone: "green", prefix: "▲ ", hint: "Başlangıç sırasına göre" },
          { label: "Gerileyen", value: movers.down, icon: "chart", tone: "red", prefix: "▼ ", hint: "Başlangıç sırasına göre" },
        ] : null}
      />

      {hydrated && topThree.length > 0 && (
        <div className="podium" aria-label="İlk üç takım">
          {topThree.map((team, index) => (
            <div key={team.team} className={`card podium__item podium__item--${index + 1} reveal`} style={{ "--i": index + 2 }}>
              <span className={`rank-badge rank-badge--${index + 1} podium__crown`}>{index + 1}</span>
              <TeamCrest name={team.team} size={index === 0 ? 76 : 60} appearance={index === 0 ? "hero" : "tile"} />
              <div className="grow">
                <div className="podium__name truncate">{team.team}</div>
                <div className="podium__country">{team.country} · {team.matches} maç</div>
              </div>
              <div className="podium__elo"><CountUp value={Math.round(team.elo)} duration={1300} delay={index * 120} /></div>
              <Movement change={team.rankChange} previousRank={team.previousRank} />
              <span className="podium__base" aria-hidden="true" />
            </div>
          ))}
        </div>
      )}

      <div className="toolbar reveal" style={{ "--i": 3 }}>
        <div className="field field--grow">
          <label htmlFor="elo-search">Takım ara</label>
          <div className="input-icon"><Icon name="search" /><input id="elo-search" className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Örn. Inter Milan veya İngiltere" /></div>
        </div>
        <div className="field">
          <label htmlFor="elo-country">Ülke</label>
          <div className="select-wrap">
            <select id="elo-country" className="select" value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="all">Tüm ülkeler</option>
              {countries.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="elo-sort">Sıralama</label>
          <div className="select-wrap">
            <select id="elo-sort" className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="elo-desc">Elo · yüksekten düşüğe</option>
              <option value="elo-asc">Elo · düşükten yükseğe</option>
              <option value="name">Takım adı</option>
            </select>
          </div>
        </div>
      </div>

      <section className="card card--pad elo-table reveal" style={{ "--i": 4 }} aria-labelledby="elo-list-title">
        <div className="card-head">
          <div><span className="eyebrow">Canlı sıralama</span><h2 id="elo-list-title" className="h2">Takımlar</h2></div>
          <span className="subtle small" aria-live="polite">{visible.length} sonuç</span>
        </div>
        {!hydrated ? (
          <div className="stack stack-sm">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 52 }} />)}</div>
        ) : visible.length ? (
          <>
            <div className="table-wrap hide-mobile">
              <table className="table">
                <thead><tr><th>Sıra</th><th>Takım / ülke</th><th className="num">Güncel Elo</th><th>Güç</th><th className="num">Maç</th><th>Sıra değişimi</th></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.team}>
                      <td><span className={`rank-badge ${r.rank <= 3 ? `rank-badge--${r.rank}` : ""}`}>{r.rank}</span></td>
                      <td><div className="cell-team"><TeamCrest name={r.team} size={36} appearance="tile" /><div style={{ minWidth: 0 }}><div className="cell-team__name">{r.team}</div><div className="cell-team__meta">{r.country || "Ülke belirtilmemiş"}</div></div></div></td>
                      <td className="num"><span className="elo-value">{Math.round(r.elo)}</span></td>
                      <td><div className="elo-bar"><ProbBar value={(r.elo - minElo) / (maxElo - minElo)} tone="blue" /></div></td>
                      <td className="num">{r.matches}</td>
                      <td><Movement change={r.rankChange} previousRank={r.previousRank} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="show-mobile">
              <div className="stack stack-sm">
                {shown.map((r) => (
                  <div key={r.team} className="elo-card">
                    <span className={`rank-badge ${r.rank <= 3 ? `rank-badge--${r.rank}` : ""}`}>{r.rank}</span>
                    <div className="row" style={{ "--gap": "10px", minWidth: 0 }}>
                      <TeamCrest name={r.team} size={34} appearance="tile" />
                      <div style={{ minWidth: 0 }}><div className="strong truncate">{r.team}</div><div className="subtle xs truncate">{r.country || "Ülke belirtilmemiş"} · {r.matches} maç</div></div>
                    </div>
                    <div style={{ textAlign: "right" }}><div className="elo-value">{Math.round(r.elo)}</div><Movement change={r.rankChange} previousRank={r.previousRank} /></div>
                  </div>
                ))}
              </div>
            </div>
            {visible.length > shown.length && (
              <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
                <button type="button" className="btn" onClick={() => setLimit((n) => n + PAGE)}>Daha fazla göster ({visible.length - shown.length} takım kaldı)</button>
              </div>
            )}
          </>
        ) : (
          <EmptyState icon="search" title="Eşleşen takım yok" actions={<button type="button" className="btn btn--sm" onClick={() => { setQuery(""); setCountry("all"); }}>Filtreleri temizle</button>}>Bu aramayla eşleşen takım bulunamadı.</EmptyState>
        )}
      </section>

      <EloRangeExplorer />

      <div className="row row--wrap subtle xs" style={{ "--gap": "14px" }}>
        <span className="strong" style={{ fontWeight: 600 }}>Sıra değişimi başlangıç Elo listesinden bugüne hesaplanır:</span>
        <Movement change={1} previousRank={2} />
        <Movement change={-1} previousRank={2} />
        <Movement change={0} previousRank={1} />
        <span className="badge badge--info">Yeni Elo</span>
      </div>
    </div>
  );
}
