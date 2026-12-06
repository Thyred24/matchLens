// Short SportScore sync for serverless hosting: fetches a small date window and writes it to the Supabase mirror
// (and to the local SQLite file when one is writable). Same SportScore fetch/normalise code as scripts/sync-football.mjs.
import { existsSync } from "node:fs";
import { COMPETITIONS, fetchCompetitionDate } from "./sportscore.mjs";
import { DEFAULT_DATABASE_PATH, logFootballSync, openFootballDatabase, upsertFootballMatches } from "./football-db.mjs";
import { footballCloudConfig, logCloudSync, toCloudRow, upsertCloudRows } from "./football-cloud.mjs";
import { clearFootballFeedCache } from "./football-source.mjs";

const istanbulDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(d);
const shift = (date, days) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function syncFootballWindow({ back = 2, ahead = 3, from, to, origin = "cron", budgetMs = 50_000 } = {}) {
  const startedAt = new Date().toISOString();
  const today = istanbulDate();
  const start = from || shift(today, -Math.max(0, Math.min(10, back)));
  const end = to || shift(today, Math.max(0, Math.min(14, ahead)));
  const dates = [];
  for (let d = start; d <= end && dates.length < 15; d = shift(d, 1)) dates.push(d);
  const t0 = Date.now();
  const rows = [];
  let requests = 0, failed = 0, stoppedEarly = false;
  outer: for (const date of dates) {
    for (const competition of COMPETITIONS) {
      if (Date.now() - t0 > budgetMs) { stoppedEarly = true; break outer; }
      try { rows.push(...(await fetchCompetitionDate({ competition, date }))); } catch { failed += 1; }
      requests += 1;
      await wait(120);
    }
  }
  const resultCount = rows.filter((r) => r.homeGoals !== null && r.awayGoals !== null).length;
  const seasons = [...new Set(rows.map((r) => r.season))].sort((a, b) => a - b);
  const entry = { startedAt, completedAt: new Date().toISOString(), seasons, fixtureCount: rows.length, resultCount, origin, error: failed ? `${failed}/${requests} istek başarısız` : null };

  let cloud = 0, local = false;
  if (footballCloudConfig()) { cloud = await upsertCloudRows(rows.map(toCloudRow)); await logCloudSync(entry); }
  if (existsSync(DEFAULT_DATABASE_PATH)) {
    let db;
    try { db = openFootballDatabase(); upsertFootballMatches(db, rows); logFootballSync(db, entry); local = true; } catch { local = false; } finally { db?.close(); }
  }
  clearFootballFeedCache();
  return { from: start, to: end, days: dates.length, requests, failed, matches: rows.length, results: resultCount, cloud, local, stoppedEarly };
}
