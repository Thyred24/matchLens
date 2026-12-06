import data from "@/lib/data.json";
import { canonicalTeamName, teamKey } from "@/lib/football";
import { guardApi, json } from "@/lib/server/auth/session";
import { analyzeDataQuality, openExistingFootballDatabase, readMatchRows } from "@/lib/server/admin-data.mjs";
import { footballCloudConfig, readCloudRows } from "@/lib/server/football-cloud.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  const db = openExistingFootballDatabase();
  if (!db) {
    if (!footballCloudConfig()) return json({ available: false, reason: "Kontrol edilecek maç veritabanı bulunamadı." });
    try {
      const knownKeys = new Set(data.ratings.map((row) => teamKey(row.team)));
      const rows = (await readCloudRows(data.asOf)).map((r) => ({ ...r, home_goals: r.home_goals == null ? null : Number(r.home_goals), away_goals: r.away_goals == null ? null : Number(r.away_goals) }));
      return json({ available: true, asOf: data.asOf, ...analyzeDataQuality(rows, { keyOf: teamKey, knownKeys, canonicalName: canonicalTeamName }) });
    } catch {
      return json({ available: false, reason: "Supabase maç verisi okunamadı (football_matches tablosu kurulu mu?)." });
    }
  }
  try {
    const knownKeys = new Set(data.ratings.map((row) => teamKey(row.team)));
    const report = analyzeDataQuality(readMatchRows(db, data.asOf), { keyOf: teamKey, knownKeys, canonicalName: canonicalTeamName });
    return json({ available: true, asOf: data.asOf, ...report });
  } catch {
    return json({ available: false, reason: "Veri kalitesi raporu hazırlanamadı." }, 500);
  } finally {
    db.close();
  }
}
