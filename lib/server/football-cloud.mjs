// Supabase mirror of the local football_matches table, for serverless hosting (Vercel) where the local SQLite file
// is not deployed and the filesystem is read-only. Same columns, same SportScore rows — only the storage differs.
const COLUMNS = "provider,external_id,match_id,competition_id,competition,season,kickoff,round,status_code,status,home_team_id,home,away_team_id,away,home_goals,away_goals,source,updated_at";

export function footballCloudConfig() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

async function rest(config, path, { method = "GET", body, prefer, range } = {}) {
  const headers = { apikey: config.key, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  if (range) { headers["Range-Unit"] = "items"; headers.Range = range; }
  const response = await fetch(`${config.url}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    const error = new Error(`Supabase ${response.status}: ${text.slice(0, 200)}`);
    error.status = response.status;
    error.missingTable = response.status === 404 || /football_matches|relation .* does not exist|PGRST205/i.test(text);
    throw error;
  }
  return response.status === 204 ? null : response.json().catch(() => null);
}

/** Camel-case SportScore records (normalizeSportScoreMatch) → table rows. */
export function toCloudRow(r) {
  return {
    provider: r.provider, external_id: String(r.externalId), match_id: r.matchId, competition_id: r.competitionId, competition: r.competition,
    season: r.season, kickoff: r.kickoff, round: r.round ?? null, status_code: r.statusCode, status: r.status,
    home_team_id: r.homeTeamId ?? null, home: r.home, away_team_id: r.awayTeamId ?? null, away: r.away,
    home_goals: r.homeGoals ?? null, away_goals: r.awayGoals ?? null, source: r.source, updated_at: r.updatedAt,
  };
}

export async function upsertCloudRows(rows, config = footballCloudConfig()) {
  if (!config || !rows.length) return 0;
  for (let i = 0; i < rows.length; i += 500) {
    await rest(config, "football_matches?on_conflict=provider,external_id", { method: "POST", body: rows.slice(i, i + 500), prefer: "resolution=merge-duplicates,return=minimal" });
  }
  return rows.length;
}

export async function readCloudRows(fromDate, config = footballCloudConfig()) {
  if (!config) return [];
  const rows = [];
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const page = await rest(config, `football_matches?select=${COLUMNS}&kickoff=gte.${encodeURIComponent(fromDate)}&order=kickoff.asc,match_id.asc`, { range: `${offset}-${offset + 999}` });
    rows.push(...(page || []));
    if (!page || page.length < 1000) break;
  }
  return rows;
}

export async function logCloudSync(entry, config = footballCloudConfig()) {
  if (!config) return;
  await rest(config, "football_sync_runs", { method: "POST", body: { started_at: entry.startedAt, completed_at: entry.completedAt, season_list: entry.seasons.join(","), fixture_count: entry.fixtureCount, result_count: entry.resultCount, error: entry.error || null, origin: entry.origin || null }, prefer: "return=minimal" }).catch(() => null);
}

export async function lastCloudSync(config = footballCloudConfig()) {
  if (!config) return null;
  const rows = await rest(config, "football_sync_runs?select=started_at,completed_at,fixture_count,result_count,error,origin&order=started_at.desc&limit=1").catch(() => null);
  return rows?.[0] || null;
}

/** Same shape as admin-data readSyncOverview(), computed from the Supabase mirror. */
export async function cloudSyncOverview(config = footballCloudConfig()) {
  if (!config) return null;
  const rows = await readCloudRows("2000-01-01", config);
  const runsRaw = (await rest(config, "football_sync_runs?select=id,started_at,completed_at,season_list,fixture_count,result_count,error&order=started_at.desc&limit=20").catch(() => [])) || [];
  const runs = runsRaw.map((run) => ({ ...run, ok: !run.error }));
  const finalCodes = new Set(["FT", "AET", "PEN"]);
  const dates = rows.map((r) => String(r.kickoff).slice(0, 10)).sort();
  const byComp = new Map();
  for (const r of rows) {
    const c = byComp.get(r.competition) || { competition: r.competition, total: 0, finished: 0, last_updated: null };
    c.total += 1; if (finalCodes.has(r.status_code)) c.finished += 1;
    if (!c.last_updated || r.updated_at > c.last_updated) c.last_updated = r.updated_at;
    byComp.set(r.competition, c);
  }
  return {
    runs,
    lastRun: runs[0] || null,
    lastSuccessfulRun: runs.find((run) => !run.error) || null,
    totals: {
      total: rows.length,
      finished: rows.filter((r) => finalCodes.has(r.status_code) && r.home_goals != null && r.away_goals != null).length,
      scheduled: rows.filter((r) => r.status_code === "NS").length,
      lastUpdated: rows.reduce((m, r) => (!m || r.updated_at > m ? r.updated_at : m), null),
      firstDate: dates[0] || null,
      lastDate: dates.at(-1) || null,
    },
    competitions: [...byComp.values()].sort((a, b) => a.competition.localeCompare(b.competition)),
    rows,
  };
}
