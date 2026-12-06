// Scheduled SportScore sync for serverless hosting. Call with "Authorization: Bearer $CRON_SECRET".
// Optional query: ?back=2&ahead=3 (days around today, Istanbul) or ?from=YYYY-MM-DD&to=YYYY-MM-DD (max 15 days).
import { timingSafeEqual } from "node:crypto";
import { syncFootballWindow } from "@/lib/server/football-sync.mjs";
import { footballCloudConfig } from "@/lib/server/football-cloud.mjs";
import { json } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const authorized = (request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(String(request.headers.get("authorization") || ""));
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
};
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : undefined);

export async function GET(request) {
  if (!authorized(request)) return json({ error: "Yetkisiz." }, 401);
  if (!footballCloudConfig()) return json({ error: "SUPABASE_URL ve SUPABASE_SECRET_KEY tanımlı değil; eşitleme sonucu saklanamaz." }, 503);
  const q = new URL(request.url).searchParams;
  try {
    const result = await syncFootballWindow({ back: Number(q.get("back") ?? 2), ahead: Number(q.get("ahead") ?? 3), from: day(q.get("from")), to: day(q.get("to")), origin: "cron" });
    return json(result);
  } catch (error) {
    console.error("Football sync failed:", error?.message);
    return json({ error: error?.missingTable ? "Supabase'de football_matches tablosu yok: supabase/football-setup.sql dosyasını çalıştırın." : "Eşitleme başarısız oldu." }, 500);
  }
}
