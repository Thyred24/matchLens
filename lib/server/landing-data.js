// Server-side, read-only snapshot for the public landing page. Every number shown there comes from
// lib/data.json or the local SportScore database; nothing is invented when data is missing.
import data from "@/lib/data.json";
import { canonicalTeamName, getAllMatches, hasScore, isoDate, matchTime, ratingFor, ratingsBefore, teamKey } from "@/lib/football";
import { compareCompletedModels, forecastNewSystem } from "@/lib/model-comparison";
import { backfillCompletedForecasts } from "@/lib/football";
import { matchData } from "@/lib/server/matches";
import { COMPETITIONS } from "@/lib/server/sportscore.mjs";
import { istanbulToday } from "@/lib/ui-format";
import { scoreGridFrom } from "@/lib/score-grid";

// Overall accuracy of the selected (new) model on finished matches since the baseline date. Each match is
// scored with a backtest that only uses data from before that match (same functions as the Performance page).
let perfCache = { key: "", at: 0, value: null };
function overallPerformance(fixtures, results) {
  const key = `${results.length}|${results.at(-1)?.matchId || ""}`;
  if (perfCache.value && perfCache.key === key && Date.now() - perfCache.at < 10 * 60 * 1000) return perfCache.value;
  let value = null;
  try {
    const records = backfillCompletedForecasts(fixtures, results, []).forecasts;
    const report = compareCompletedModels(records, results, {});
    if (!report.unavailable && report.evaluationMatches > 0) {
      const m = report.models.learned;
      const names = [...new Set(report.rows.map((row) => row.competition).filter(Boolean))];
      const leagues = names.map((name) => {
        const r = compareCompletedModels(records, results, { competition: name });
        return { name, hits: r.models.learned.main.hits, matches: r.models.learned.main.matches, accuracy: r.models.learned.main.accuracy };
      }).filter((l) => l.matches >= 5).sort((a, b) => b.accuracy - a.accuracy);
      const rows = [...report.rows].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
      const recent = rows.slice(-12).map((row) => ({ home: row.home, away: row.away, date: row.date, market: row.learnedMain?.market || "", hit: row.learnedMain?.hit ?? null }));
      value = {
        evaluated: report.evaluationMatches,
        from: rows[0]?.date || null,
        to: rows.at(-1)?.date || null,
        main: { hits: m.main.hits, matches: m.main.matches, accuracy: m.main.accuracy },
        risk: { hits: m.risk.hits, matches: m.risk.matches, accuracy: m.risk.accuracy },
        oneXtwo: { hits: m.hits, matches: m.matches, accuracy: m.accuracy },
        brier: m.brier,
        logLoss: m.logLoss,
        leagues,
        recent,
      };
    }
  } catch (error) {
    console.error("Landing performance summary failed:", error?.message);
  }
  perfCache = { key, at: Date.now(), value };
  return value;
}

/** Lens Form v1.0 main-pick accuracy for the dashboard summary strip (same cached backtest as the landing page). */
export async function getModelAccuracy() {
  try {
    const d = await matchData();
    return overallPerformance(d.fixtures, d.results)?.main || null;
  } catch (error) {
    console.error("Model accuracy summary failed:", error?.message);
    return null;
  }
}

const plainPick = (pick) => (pick ? { market: pick.market, p: Number(pick.p) } : null);

export async function getLandingData() {
  // Same sources as the app: SportScore feed (local SQLite or the Supabase mirror) + the shared cloud record.
  let feed = { fixtures: [], results: [] };
  let live = false;
  try {
    const d = await matchData();
    feed = { fixtures: d.fixtures, results: d.results };
    live = d.source !== "none" && (d.fixtures.length > 0 || d.results.length > 0);
  } catch (error) { console.error("Landing data failed:", error?.message); }
  const results = feed.results;
  const current = ratingsBefore("9999-12-31", results);
  const unique = new Map();
  for (const team of data.ratings) unique.set(teamKey(team.team), { team: team.team, country: team.country, elo: current.get(teamKey(team.team)) ?? team.elo });
  for (const match of [...feed.fixtures, ...results]) {
    for (const name of [match.home, match.away]) {
      if (!name || unique.has(teamKey(name))) continue;
      const rating = ratingFor(name, current);
      unique.set(teamKey(name), { team: canonicalTeamName(name), country: rating?.country || "Yeni katılan", elo: rating?.elo ?? 1500 });
    }
  }
  const ranking = [...unique.values()].sort((a, b) => b.elo - a.elo || a.team.localeCompare(b.team, "tr"));

  const today = istanbulToday();
  const upcoming = getAllMatches(feed.fixtures, results)
    .filter((match) => isoDate(match) >= today && !hasScore(match) && match.status !== "Tamamlandı")
    .sort((a, b) => `${isoDate(a)}T${matchTime(a) || "23:59"}`.localeCompare(`${isoDate(b)}T${matchTime(b) || "23:59"}`));

  let sample = null;
  for (const match of upcoming.slice(0, 15)) {
    const ratings = ratingsBefore(isoDate(match), results);
    const home = ratingFor(match.home, ratings), away = ratingFor(match.away, ratings);
    if (!home || !away) continue;
    const forecast = forecastNewSystem(match, results, home.elo, away.elo);
    if (!forecast) continue;
    sample = { kind: "upcoming", match: { id: String(match.id), home: match.home, away: match.away, competition: match.competition || "", date: isoDate(match), time: matchTime(match) || "" }, homeElo: home.elo, awayElo: away.elo, forecast: { main: plainPick(forecast.main), risk: plainPick(forecast.risk), probs: forecast.probs, exact: forecast.exact, lh: forecast.lh, la: forecast.la } };
    break;
  }
  if (!sample) {
    // No upcoming fixture available: show the model on the most recent historical match and say so.
    const last = [...data.matches].filter((m) => m.homeEloBefore != null && m.awayEloBefore != null).sort((a, b) => String(b.kickoff).localeCompare(String(a.kickoff)))[0];
    const forecast = last ? forecastNewSystem({ ...last, date: isoDate(last) }, results, Number(last.homeEloBefore), Number(last.awayEloBefore)) : null;
    if (forecast) sample = { kind: "history", match: { id: String(last.id), home: last.home, away: last.away, competition: last.competition, date: isoDate(last), time: matchTime(last) || "", homeGoals: last.homeGoals, awayGoals: last.awayGoals }, homeElo: Number(last.homeEloBefore), awayElo: Number(last.awayEloBefore), forecast: { main: plainPick(forecast.main), risk: plainPick(forecast.risk), probs: forecast.probs, exact: forecast.exact, lh: forecast.lh, la: forecast.la } };
  }

  // Elo race: current top 8 with their baseline (starting list) ratings for the animated transition.
  const baselineMap = new Map(data.ratings.map((r) => [teamKey(r.team), Number(r.elo)]));
  const raceTop = ranking.slice(0, 8).map((team, index) => ({ team: team.team, elo: team.elo, rank: index + 1, baseline: baselineMap.get(teamKey(team.team)) ?? 1500 }));
  const byBaseline = [...raceTop].sort((a, b) => b.baseline - a.baseline || a.team.localeCompare(b.team, "tr"));
  byBaseline.forEach((row, index) => { row.baselineRank = index + 1; });

  return {
    live,
    performance: overallPerformance(feed.fixtures, results),
    upcoming: upcoming.slice(0, 6).map((m) => ({ id: String(m.id), home: m.home, away: m.away, competition: m.competition || "", date: isoDate(m), time: matchTime(m) || "" })),
    race: raceTop,
    scoreGrid: sample ? scoreGridFrom(sample.forecast.lh, sample.forecast.la) : null,
    asOf: data.asOf,
    top: ranking.slice(0, 6),
    sample,
    stats: {
      teams: ranking.length,
      competitions: COMPETITIONS.length,
      competitionNames: COMPETITIONS.map((c) => c.name),
      historyMatches: data.matches.length,
      liveResults: results.length,
      upcoming: upcoming.length,
    },
  };
}
