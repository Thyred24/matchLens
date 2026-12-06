// Copies every match in the local SportScore database (data/football.sqlite) to the Supabase mirror
// (football_matches), so a serverless deployment shows the same data. Run: npm run push:football
// Needs SUPABASE_URL and SUPABASE_SECRET_KEY in the environment or in .env.local / .env.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_DATABASE_PATH, openFootballDatabase } from "../lib/server/football-db.mjs";
import { footballCloudConfig, logCloudSync, upsertCloudRows } from "../lib/server/football-cloud.mjs";

for (const file of [".env.local", ".env"]) {
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

if (!footballCloudConfig()) { console.error("SUPABASE_URL ve SUPABASE_SECRET_KEY gerekli (.env.local)."); process.exit(1); }
if (!existsSync(DEFAULT_DATABASE_PATH)) { console.error("data/football.sqlite bulunamadı. Önce: npm run sync:football"); process.exit(1); }

const db = openFootballDatabase();
try {
  const rows = db.prepare("SELECT provider, external_id, match_id, competition_id, competition, season, kickoff, round, status_code, status, home_team_id, home, away_team_id, away, home_goals, away_goals, source, updated_at FROM football_matches ORDER BY kickoff").all();
  const startedAt = new Date().toISOString();
  const sent = await upsertCloudRows(rows.map((r) => ({ ...r, external_id: String(r.external_id) })));
  const results = rows.filter((r) => r.home_goals != null && r.away_goals != null).length;
  await logCloudSync({ startedAt, completedAt: new Date().toISOString(), seasons: [...new Set(rows.map((r) => r.season))].sort(), fixtureCount: sent, resultCount: results, origin: "push" });
  console.log(`Supabase'e aktarıldı: ${sent} maç (${results} sonuçlu).`);
} catch (error) {
  console.error("Aktarım başarısız:", error?.message);
  if (error?.missingTable) console.error("Önce supabase/football-setup.sql dosyasını Supabase SQL Editor'da çalıştırın.");
  process.exitCode = 1;
} finally {
  db.close();
}
