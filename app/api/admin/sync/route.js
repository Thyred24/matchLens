import { guardApi, json } from "@/lib/server/auth/session";
import { openExistingFootballDatabase, readSyncOverview } from "@/lib/server/admin-data.mjs";
import { cloudSyncOverview, footballCloudConfig } from "@/lib/server/football-cloud.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  const db = openExistingFootballDatabase();
  if (!db) {
    if (!footballCloudConfig()) return json({ available: false, reason: "Bu ortamda yerel SportScore veritabanı (data/football.sqlite) yok ve Supabase ayarlı değil. Sunucusuz kurulumda SUPABASE_URL / SUPABASE_SECRET_KEY tanımlayıp supabase/football-setup.sql dosyasını çalıştırın." });
    try {
      const { rows, ...overview } = await cloudSyncOverview();
      return json({ available: true, source: "supabase", ...overview });
    } catch (error) {
      return json({ available: false, reason: error?.missingTable ? "Supabase'de football_matches tablosu yok. supabase/football-setup.sql dosyasını SQL Editor'da çalıştırın." : "Supabase eşitleme kayıtları okunamadı." }, error?.missingTable ? 200 : 500);
    }
  }
  try {
    return json({ available: true, source: "sqlite", ...readSyncOverview(db) });
  } catch {
    return json({ available: false, reason: "Eşitleme kayıtları okunamadı." }, 500);
  } finally {
    db.close();
  }
}
