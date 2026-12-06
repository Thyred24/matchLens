import { mailConfigured } from "@/lib/server/auth/mail.mjs";
import { getAuthStore, supabaseConfig } from "@/lib/server/auth/store.mjs";
import { errorResponse, guardApi, json } from "@/lib/server/auth/session";
import { membershipOf } from "@/lib/plans.mjs";
import { openExistingFootballDatabase, readSyncOverview } from "@/lib/server/admin-data.mjs";
import { cloudSyncOverview, footballCloudConfig } from "@/lib/server/football-cloud.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const store = getAuthStore();
    const users = await store.userActivity();
    const now = Date.now();
    const within = (value, days) => { const t = Date.parse(value || ""); return Number.isFinite(t) && now - t <= days * DAY; };
    // Weekly registration buckets (oldest first), Monday-based in Europe/Istanbul is not needed for a trend line.
    const weeks = Array.from({ length: 8 }, (_, index) => {
      const end = now - (7 - index) * 7 * DAY;
      const start = end - 7 * DAY;
      return { start: new Date(start).toISOString().slice(0, 10), end: new Date(end).toISOString().slice(0, 10), count: users.filter((u) => { const t = Date.parse(u.created_at); return t > start && t <= end; }).length };
    });
    weeks[7].count = users.filter((u) => { const t = Date.parse(u.created_at); return t > now - 7 * DAY; }).length;
    const feedback = await store.feedbackCounts().catch(() => []);
    const planRequests = await store.listPlanRequests({ status: "open", pageSize: 5 }).catch(() => ({ total: 0 }));
    const openOf = (kind) => feedback.filter((row) => row.kind === kind && row.status === "open").reduce((sum, row) => sum + Number(row.n), 0);
    let sync = null;
    const db = openExistingFootballDatabase();
    if (db) { try { const overview = readSyncOverview(db); sync = { lastRun: overview.lastRun, lastSuccessfulRun: overview.lastSuccessfulRun, totals: overview.totals }; } finally { db.close(); } }
    else if (footballCloudConfig()) { try { const overview = await cloudSyncOverview(); sync = { lastRun: overview.lastRun, lastSuccessfulRun: overview.lastSuccessfulRun, totals: overview.totals }; } catch { sync = null; } }
    return json({
      users: {
        total: users.length,
        admins: users.filter((u) => u.role === "admin").length,
        disabled: users.filter((u) => u.status === "disabled").length,
        active7: users.filter((u) => within(u.last_seen_at, 7)).length,
        active30: users.filter((u) => within(u.last_seen_at, 30)).length,
        new7: users.filter((u) => within(u.created_at, 7)).length,
        new30: users.filter((u) => within(u.created_at, 30)).length,
        premium: users.filter((u) => { const m = membershipOf(u, now); return m.tier === "premium" && !m.trial; }).length,
        trial: users.filter((u) => { const m = membershipOf(u, now); return m.tier === "premium" && m.trial; }).length,
        free: users.filter((u) => membershipOf(u, now).tier === "free").length,
        weeks,
      },
      feedback: { openFeedback: openOf("feedback"), openErrors: openOf("error"), openResets: openOf("reset_request"), openPlanRequests: planRequests.total || 0 },
      sync,
      environment: { accountStore: store.backend, cloudData: Boolean(supabaseConfig()), mail: mailConfigured(), registration: String(process.env.APP_ALLOW_REGISTRATION ?? "true").toLowerCase() !== "false" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
