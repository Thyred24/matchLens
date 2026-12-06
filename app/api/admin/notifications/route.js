import { audit } from "@/lib/server/auth/service.mjs";
import { getAuthStore } from "@/lib/server/auth/store.mjs";
import { mailConfigured, sendMatchDayMail } from "@/lib/server/auth/mail.mjs";
import { runMatchDayNotifications } from "@/lib/server/premium/service.mjs";
import { sameTeam, todayMatches } from "@/lib/server/matches";
import { errorResponse, forbiddenCrossSite, guardApi, json, requestOrigin, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    if (!mailConfigured()) return json({ error: "E-posta servisi (RESEND_API_KEY, APP_MAIL_FROM) yapılandırılmadığı için bildirim gönderilemez.", code: "mail" }, 503);
    const result = await runMatchDayNotifications({ todayMatches, sameTeam, sendMail: sendMatchDayMail, origin: requestOrigin(request) });
    await audit(getAuthStore(), user, "admin.notifications_run", { type: "system", id: "match_day" }, result);
    return json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
