// "Şimdi eşitle" from the admin panel: same short SportScore sync as the scheduled job.
import { syncFootballWindow } from "@/lib/server/football-sync.mjs";
import { footballCloudConfig } from "@/lib/server/football-cloud.mjs";
import { audit } from "@/lib/server/auth/service.mjs";
import { getAuthStore } from "@/lib/server/auth/store.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, readJson, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : undefined);

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const body = await readJson(request).catch(() => ({}));
    if (!footballCloudConfig()) return json({ error: "Supabase ayarlı değil. Yerel kurulumda npm run sync:football kullanın." }, 503);
    const result = await syncFootballWindow({ from: day(body.from), to: day(body.to), back: 2, ahead: 3, origin: `admin:${user.email}` });
    await audit(getAuthStore(), user, "admin.football_sync", { type: "system", id: "sportscore" }, result);
    return json(result);
  } catch (error) {
    if (error?.missingTable) return json({ error: "Supabase'de football_matches tablosu yok: supabase/football-setup.sql dosyasını çalıştırın." }, 500);
    return errorResponse(error);
  }
}
