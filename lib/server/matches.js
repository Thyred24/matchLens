// Server-side view of the same match data the app shows: local SportScore database + shared cloud state + seed
// fixtures. Read-only; used to validate unlocks/picks, settle picks and find match-day fixtures.
import data from "@/lib/data.json";
import { FORECAST_VERSION, evaluateMarket, getAllMatches, hasScore, isoDate, ratingFor, ratingsBefore, teamKey } from "@/lib/football";
import { forecastNewSystem } from "@/lib/model-comparison";
import { openFootballDatabase, readFootballFeed } from "@/lib/server/football-db.mjs";
import { supabaseConfig } from "@/lib/server/auth/store.mjs";

const TTL = 60 * 1000;
let cache = { at: 0, value: null, pending: null };

const mergeRows = (saved = [], incoming = [], key) => {
  const rows = new Map(saved.map((row) => [String(row?.[key] ?? ""), row]));
  for (const row of incoming) rows.set(String(row?.[key] ?? ""), { ...rows.get(String(row?.[key] ?? "")), ...row });
  rows.delete("");
  return [...rows.values()];
};

async function readCloud() {
  const config = supabaseConfig();
  if (!config) return { fixtures: [], results: [], forecasts: [] };
  try {
    const response = await fetch(`${config.url.replace(/\/$/, "")}/rest/v1/app_state?id=eq.1&select=fixtures,results,forecasts`, { headers: { apikey: config.key, Accept: "application/json" }, cache: "no-store" });
    if (!response.ok) return { fixtures: [], results: [], forecasts: [] };
    const [row] = await response.json();
    return { fixtures: row?.fixtures || [], results: row?.results || [], forecasts: row?.forecasts || [] };
  } catch { return { fixtures: [], results: [], forecasts: [] }; }
}

function readFeed() {
  let db;
  try { db = openFootballDatabase(); return readFootballFeed(db, data.asOf); }
  catch { return { fixtures: [], results: [] }; }
  finally { db?.close(); }
}

async function load() {
  const cloud = await readCloud();
  const feed = readFeed();
  const fixtures = mergeRows(cloud.fixtures, feed.fixtures, "id");
  const results = mergeRows(cloud.results, feed.results, "matchId");
  const matches = getAllMatches(fixtures, results);
  return { fixtures, results, forecasts: cloud.forecasts, matches, byId: new Map(matches.map((m) => [String(m.id), m])), resultById: new Map(results.map((r) => [String(r.matchId), r])) };
}

export async function matchData() {
  if (cache.value && Date.now() - cache.at < TTL) return cache.value;
  if (!cache.pending) cache.pending = load().then((value) => { cache = { at: Date.now(), value, pending: null }; return value; }).catch((error) => { cache.pending = null; throw error; });
  return cache.pending;
}

export async function findMatch(id) {
  const d = await matchData();
  const match = d.byId.get(String(id));
  if (!match) return null;
  const result = d.resultById.get(String(id)) || (hasScore(match) ? { homeGoals: match.homeGoals, awayGoals: match.awayGoals } : null);
  return { match, result };
}

/** MatchLens' main pick and hard alternative for a match — the same calculation the analysis page shows. */
export async function forecastFor(match) {
  const d = await matchData();
  const date = isoDate(match);
  const map = ratingsBefore(date, d.results);
  const home = ratingFor(match.home, map), away = ratingFor(match.away, map);
  if (!home || !away) return null;
  const learned = forecastNewSystem(match, d.results, home.elo, away.elo);
  if (!learned) return null;
  const saved = d.forecasts.find((f) => String(f.matchId) === String(match.id));
  const useSaved = saved?.forecast && Number(saved.version || 0) >= FORECAST_VERSION && saved?.comparison?.learned;
  return { ...learned, ...(useSaved ? saved.comparison.learned : {}) };
}

export async function todayMatches(day) {
  const d = await matchData();
  return d.matches.filter((m) => isoDate(m) === day && !hasScore(m) && !d.resultById.has(String(m.id)));
}

export const sameTeam = (a, b) => Boolean(a && b) && teamKey(a) === teamKey(b);
export const evaluate = evaluateMarket;
export const matchDeps = { findMatch, forecastFor, evaluate };
