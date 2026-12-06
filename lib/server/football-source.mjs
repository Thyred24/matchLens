// One place that answers "where does the match feed come from?":
// 1) the local SportScore SQLite database (data/football.sqlite) when it exists and has rows — local / self-hosted;
// 2) otherwise the Supabase mirror (football_matches) — serverless hosting such as Vercel;
// 3) otherwise an empty feed (the app still works with the built-in historical data).
import { existsSync } from "node:fs";
import { DEFAULT_DATABASE_PATH, feedFromRows, openFootballDatabase, readFootballFeed } from "./football-db.mjs";
import { footballCloudConfig, readCloudRows } from "./football-cloud.mjs";

const TTL = 60 * 1000;
const cache = new Map();

function readLocal(fromDate) {
  if (!existsSync(DEFAULT_DATABASE_PATH)) return null;
  let db;
  try {
    db = openFootballDatabase();
    const count = db.prepare("SELECT COUNT(*) AS n FROM football_matches").get().n;
    return count ? readFootballFeed(db, fromDate) : null;
  } catch { return null; } finally { db?.close(); }
}

export async function loadFootballFeed(fromDate, { fresh = false } = {}) {
  const hit = cache.get(fromDate);
  if (!fresh && hit && Date.now() - hit.at < TTL) return hit.value;
  let value = null;
  const local = readLocal(fromDate);
  if (local) value = { ...local, source: "sqlite" };
  else if (footballCloudConfig()) {
    try { value = { ...feedFromRows(await readCloudRows(fromDate)), source: "supabase" }; }
    catch (error) { console.error("Supabase football feed failed:", error?.message); value = { fixtures: [], results: [], source: "supabase", error: error?.missingTable ? "missing_table" : "unavailable" }; }
  } else value = { fixtures: [], results: [], source: "none" };
  cache.set(fromDate, { at: Date.now(), value });
  return value;
}

export function clearFootballFeedCache() { cache.clear(); }
