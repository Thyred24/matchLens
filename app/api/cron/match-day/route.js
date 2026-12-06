// Daily match-day invitations for Premium users. Call with "Authorization: Bearer $CRON_SECRET"
// (Vercel Cron sends this header automatically when CRON_SECRET is set). See vercel.json.
import { timingSafeEqual } from "node:crypto";
import { mailConfigured, sendMatchDayMail } from "@/lib/server/auth/mail.mjs";
import { runMatchDayNotifications } from "@/lib/server/premium/service.mjs";
import { sameTeam, todayMatches } from "@/lib/server/matches";
import { json, requestOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const authorized = (request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(String(request.headers.get("authorization") || ""));
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

export async function GET(request) {
  if (!authorized(request)) return json({ error: "Yetkisiz." }, 401);
  if (!mailConfigured()) return json({ skipped: true, reason: "mail_not_configured" });
  try {
    return json(await runMatchDayNotifications({ todayMatches, sameTeam, sendMail: sendMatchDayMail, origin: requestOrigin(request) }));
  } catch (error) {
    console.error("Match-day notifications failed:", error?.message);
    return json({ error: "Bildirimler gönderilemedi." }, 500);
  }
}
