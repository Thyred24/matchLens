import { guardApi, json } from "@/lib/server/auth/session";
import { openExistingFootballDatabase, readSyncOverview } from "@/lib/server/admin-data.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  const db = openExistingFootballDatabase();
  if (!db) return json({ available: false, reason: "Bu ortamda yerel SportScore veritabanı (data/football.sqlite) bulunamadı. Eşitleme betiği henüz çalıştırılmamış olabilir veya uygulama kalıcı yerel disk olmadan çalışıyor." });
  try {
    return json({ available: true, ...readSyncOverview(db) });
  } catch {
    return json({ available: false, reason: "Eşitleme kayıtları okunamadı." }, 500);
  } finally {
    db.close();
  }
}
