import data from "@/lib/data.json";
import { canonicalTeamName, teamKey } from "@/lib/football";
import { guardApi, json } from "@/lib/server/auth/session";
import { analyzeDataQuality, openExistingFootballDatabase, readMatchRows } from "@/lib/server/admin-data.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  const db = openExistingFootballDatabase();
  if (!db) return json({ available: false, reason: "Kontrol edilecek yerel maç veritabanı bulunamadı." });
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
