"use client";

import { useEffect, useMemo, useState } from "react";
import { canonicalTeamName, data, ratingsBefore, teamKey } from "@/lib/football";
import { useI18n } from "@/components/i18n";
import { useFootballStore } from "@/components/store";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";
import { EmptyState, PageHead, ProbBar } from "@/components/ui";
import { CountUp } from "@/components/landing/motion";
import { EloRangeExplorer } from "@/components/elo/range-explorer";

const PAGE = 50;

function Movement({ change, previousRank }) {
  const { t } = useI18n();
  if (previousRank == null) return <span className="badge badge--info">{t("elo.newElo")}</span>;
  if (change > 0) return <span className="movement movement--up" title={t("elo.wasRank", { rank: previousRank })}>{t("elo.upN", { n: change })}</span>;
  if (change < 0) return <span className="movement movement--down" title={t("elo.wasRank", { rank: previousRank })}>{t("elo.downN", { n: Math.abs(change) })}</span>;
  return <span className="movement movement--same">{t("elo.same", { rank: previousRank })}</span>;
}

export default function EloPage() {
  const { fixtures, results, hydrated } = useFootballStore();
  const { t, fmt, status } = useI18n();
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
    // Country search matches both the stored (Turkish) and the displayed name.
    const rows = rankings.filter((r) => (country === "all" || r.country === country) && (!q || r.team.toLocaleLowerCase("tr").includes(q) || String(r.country || "").toLocaleLowerCase("tr").includes(q) || String(status(r.country || "")).toLocaleLowerCase("tr").includes(q)));
    if (sort === "elo-asc") rows.sort((a, b) => a.elo - b.elo || a.team.localeCompare(b.team, "tr"));
    else if (sort === "name") rows.sort((a, b) => a.team.localeCompare(b.team, "tr"));
    return rows;
  }, [rankings, query, country, sort, status]);
  const maxElo = rankings[0]?.elo || 1800, minElo = (rankings.at(-1)?.elo || 1200) - 20;
  const shown = visible.slice(0, limit);
  const topThree = rankings.slice(0, 3);

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow={t("elo.eyebrow")}
        title="Elo"
        accent={t("elo.accent")}
        description={t("elo.description")}
        actions={<span className="badge badge--info badge--dot">{t("elo.current", { n: hydrated ? rankings.length : "—" })}</span>}
        loading={!hydrated}
        stats={hydrated ? [
          { label: t("elo.statTeams"), value: rankings.length, icon: "users", hint: t("elo.statTeamsHint", { date: fmt.date(data.asOf, { day: "numeric", month: "long", year: "numeric" }) }) },
          { label: t("elo.statAvg"), value: Math.round(rankings.reduce((s, r) => s + r.elo, 0) / (rankings.length || 1)), icon: "bars", tone: "brand", hint: t("elo.statAvgHint") },
          { label: t("elo.statUp"), value: movers.up, icon: "trendUp", tone: "green", prefix: "▲ ", hint: t("elo.statMoveHint") },
          { label: t("elo.statDown"), value: movers.down, icon: "chart", tone: "red", prefix: "▼ ", hint: t("elo.statMoveHint") },
        ] : null}
      />

      {hydrated && topThree.length > 0 && (
        <div className="podium" aria-label={t("elo.topThree")}>
          {topThree.map((team, index) => (
            <div key={team.team} className={`card podium__item podium__item--${index + 1} reveal`} style={{ "--i": index + 2 }}>
              <span className={`rank-badge rank-badge--${index + 1} podium__crown`} aria-label={t("elo.rankN", { n: index + 1 })}>{index + 1}</span>
              <TeamCrest name={team.team} size={index === 0 ? 72 : 56} appearance="tile" />
              <div className="podium__text">
                <div className="podium__name truncate" title={team.team}>{team.team}</div>
                <div className="podium__country">{status(team.country)} · {t("elo.matchesN", { n: team.matches })}</div>
              </div>
              <div className="podium__score">
                <span className="podium__elo"><CountUp value={Math.round(team.elo)} duration={1300} delay={index * 120} /></span>
                <span className="podium__unit">{t("elo.eloPoints")}</span>
              </div>
              {/* Rank movement only when it says something; "same rank" is left out to keep the cards calm. */}
              {team.previousRank == null || team.rankChange ? <Movement change={team.rankChange} previousRank={team.previousRank} /> : null}
            </div>
          ))}
        </div>
      )}

      <div className="toolbar reveal" style={{ "--i": 3 }}>
        <div className="field field--grow">
          <label htmlFor="elo-search">{t("elo.search")}</label>
          <div className="input-icon"><Icon name="search" /><input id="elo-search" className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("elo.searchPlaceholder")} /></div>
        </div>
        <div className="field">
          <label htmlFor="elo-country">{t("elo.country")}</label>
          <div className="select-wrap">
            <select id="elo-country" className="select" value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="all">{t("elo.allCountries")}</option>
              {countries.map((c) => <option key={c} value={c}>{status(c)}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="elo-sort">{t("elo.sort")}</label>
          <div className="select-wrap">
            <select id="elo-sort" className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="elo-desc">{t("elo.sortDesc")}</option>
              <option value="elo-asc">{t("elo.sortAsc")}</option>
              <option value="name">{t("elo.sortName")}</option>
            </select>
          </div>
        </div>
      </div>

      <section className="card card--pad elo-table reveal" style={{ "--i": 4 }} aria-labelledby="elo-list-title">
        <div className="card-head">
          <div><span className="eyebrow">{t("elo.live")}</span><h2 id="elo-list-title" className="h2">{t("elo.teams")}</h2></div>
          <span className="subtle small" aria-live="polite">{t("elo.results", { n: visible.length })}</span>
        </div>
        {!hydrated ? (
          <div className="stack stack-sm">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 52 }} />)}</div>
        ) : visible.length ? (
          <>
            <div className="table-wrap hide-mobile">
              <table className="table">
                <thead><tr><th>{t("elo.thRank")}</th><th>{t("elo.thTeam")}</th><th className="num">{t("elo.thElo")}</th><th>{t("elo.thPower")}</th><th className="num">{t("elo.thMatches")}</th><th>{t("elo.thChange")}</th></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.team}>
                      <td><span className={`rank-badge ${r.rank <= 3 ? `rank-badge--${r.rank}` : ""}`}>{r.rank}</span></td>
                      <td><div className="cell-team"><TeamCrest name={r.team} size={36} appearance="tile" /><div style={{ minWidth: 0 }}><div className="cell-team__name">{r.team}</div><div className="cell-team__meta">{r.country ? status(r.country) : t("elo.noCountry")}</div></div></div></td>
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
                      <div style={{ minWidth: 0 }}><div className="strong truncate">{r.team}</div><div className="subtle xs truncate">{r.country ? status(r.country) : t("elo.noCountry")} · {t("elo.matchesN", { n: r.matches })}</div></div>
                    </div>
                    <div style={{ textAlign: "right" }}><div className="elo-value">{Math.round(r.elo)}</div><Movement change={r.rankChange} previousRank={r.previousRank} /></div>
                  </div>
                ))}
              </div>
            </div>
            {visible.length > shown.length && (
              <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
                <button type="button" className="btn" onClick={() => setLimit((n) => n + PAGE)}>{t("elo.more", { n: visible.length - shown.length })}</button>
              </div>
            )}
          </>
        ) : (
          <EmptyState icon="search" title={t("elo.noMatch")} actions={<button type="button" className="btn btn--sm" onClick={() => { setQuery(""); setCountry("all"); }}>{t("elo.clearFilters")}</button>}>{t("elo.noMatchText")}</EmptyState>
        )}
      </section>

      <EloRangeExplorer />

      <div className="row row--wrap subtle xs" style={{ "--gap": "14px" }}>
        <span className="strong" style={{ fontWeight: 600 }}>{t("elo.legend")}</span>
        <Movement change={1} previousRank={2} />
        <Movement change={-1} previousRank={2} />
        <Movement change={0} previousRank={1} />
        <span className="badge badge--info">{t("elo.newElo")}</span>
      </div>
    </div>
  );
}
