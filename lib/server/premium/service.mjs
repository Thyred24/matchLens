// Membership, unlocks, personal picks, community pool, plan requests and match-day e-mails.
// Pure business rules with injected data access so they can be unit tested with node:test.
// Nothing here changes the Elo calculation, the forecast models or the match data — picks are stored apart and
// MatchLens' own performance numbers never include them.
import { AuthError, audit } from "../auth/service.mjs";
import { getAuthStore } from "../auth/store.mjs";
import {
  FREE_DAILY_UNLOCKS, PLAN_DURATIONS, addMonths, buildOwnMarket, cleanBadges, isStructuredMarket, istanbulDay,
  membershipOf, parseList, pickWindow, premiumPriceFor, readableMarket, summarizePicks, unlockEligible,
} from "../../plans.mjs";

const requirePremium = (user, now) => {
  if (!membershipOf(user, now).isPremium) throw new AuthError("Bu özellik Premium üyelere özeldir.", 403, "premium");
};

/* ------------------------------------------------------------ Entitlements */
export async function getEntitlements(user, { store = getAuthStore(), now = Date.now() } = {}) {
  const membership = membershipOf(user, now);
  const today = istanbulDay(now);
  const unlocks = await store.listUnlocks(user.id);
  const unlocksToday = unlocks.filter((u) => u.day === today).length;
  const openRequest = await store.findOpenPlanRequest(user.id);
  return {
    membership,
    today,
    dailyLimit: FREE_DAILY_UNLOCKS,
    unlocksToday,
    remaining: membership.isPremium ? null : Math.max(0, FREE_DAILY_UNLOCKS - unlocksToday),
    unlockedIds: unlocks.map((u) => String(u.match_id)),
    openRequest: openRequest ? { id: openRequest.id, createdAt: openRequest.created_at, source: openRequest.source } : null,
    favoriteTeam: user.favorite_team || null,
    notifyMatchDay: user.notify_match_day == null ? true : Boolean(Number(user.notify_match_day) || user.notify_match_day === true),
    followTeams: parseList(user.follow_teams),
    followLeagues: parseList(user.follow_leagues),
  };
}

export async function unlockMatch(user, matchId, { store = getAuthStore(), findMatch, now = Date.now() } = {}) {
  const membership = membershipOf(user, now);
  if (membership.isPremium) return { unlocked: true, premium: true };
  const id = String(matchId || "");
  const existing = (await store.listUnlocks(user.id)).find((u) => String(u.match_id) === id);
  if (existing) return { unlocked: true, already: true };
  const found = await findMatch(id);
  const eligible = unlockEligible(found?.match, now);
  if (!eligible.ok) throw new AuthError(eligible.reason, 403, "not_eligible");
  const day = istanbulDay(now);
  if ((await store.countUnlocksForDay(user.id, day)) >= FREE_DAILY_UNLOCKS) throw new AuthError(`Bugünkü ${FREE_DAILY_UNLOCKS} analiz hakkını kullandın. Yarın yenilenir veya Premium'a geçebilirsin.`, 429, "limit");
  await store.addUnlock({ userId: user.id, matchId: id, day });
  await audit(store, user, "plan.unlock", { type: "match", id, label: `${found.match.home} – ${found.match.away}` }, { day });
  return { unlocked: true, remaining: Math.max(0, FREE_DAILY_UNLOCKS - (await store.countUnlocksForDay(user.id, day))) };
}

/* ------------------------------------------------------------ Personal picks */
const publicPick = (row, match, result, now) => ({
  id: row.id, matchId: String(row.match_id), kind: row.kind, market: row.market, label: row.label || row.market, note: row.note || "",
  competition: row.competition, home: row.home, away: row.away, matchDate: row.match_date, kickoff: row.kickoff,
  modelP: row.model_p == null ? null : Number(row.model_p), createdAt: row.created_at, updatedAt: row.updated_at,
  status: row.status, evaluatedAt: row.evaluated_at,
  score: row.home_goals != null && row.away_goals != null ? `${row.home_goals}–${row.away_goals}` : null,
  editable: match ? pickWindow(match, result, now).open : false,
});

/**
 * Saves one selection. kind "main"/"risk" stores MatchLens' own forecast for that match (computed on the server);
 * kind "own" stores the user's own forecast. Every kind is a separate record — never a combined coupon.
 */
export async function savePick(user, input, { store = getAuthStore(), findMatch, forecastFor, now = Date.now() } = {}) {
  requirePremium(user, now);
  const kind = String(input?.kind || "");
  if (!["main", "risk", "own"].includes(kind)) throw new AuthError("Geçersiz tahmin türü.", 400);
  const found = await findMatch(String(input?.matchId || ""));
  if (!found?.match) throw new AuthError("Maç bulunamadı.", 404, "missing");
  const { match, result } = found;
  const window = pickWindow(match, result, now);
  if (!window.open) throw new AuthError(window.reason, 409, "closed");

  let market, label, modelP = null;
  if (kind === "own") {
    const text = String(input?.text || "").replace(/\s+/g, " ").trim().slice(0, 120);
    market = text || buildOwnMarket(input?.own || {});
    if (!market) throw new AuthError("Kendi tahminini seç veya yaz.", 400, "empty");
    label = isStructuredMarket(market) ? readableMarket(market, match) : market;
  } else {
    const forecast = await forecastFor(match);
    const pick = forecast?.[kind];
    if (!pick?.market) throw new AuthError("Bu maç için MatchLens tahmini üretilemedi.", 409, "no_forecast");
    market = pick.market;
    label = readableMarket(market, match);
    modelP = Number.isFinite(pick.p) ? pick.p : null;
  }
  const note = kind === "own" ? String(input?.note || "").trim().slice(0, 500) : null;
  const existing = await store.findPick(user.id, match.id, kind);
  if (existing) {
    if (kind !== "own") return publicPick(existing, match, result, now);
    await store.updatePick(existing.id, { market, label, note, updated_at: new Date(now).toISOString() });
    await audit(store, user, "pick.update", { type: "match", id: match.id, label: `${match.home} – ${match.away}` }, { kind });
    return publicPick({ ...existing, market, label, note, updated_at: new Date(now).toISOString() }, match, result, now);
  }
  const row = await store.insertPick({
    user_id: String(user.id), match_id: String(match.id), kind, market, label, note, model_p: modelP,
    competition: match.competition || null, home: match.home, away: match.away,
    match_date: String(match.date || "").slice(0, 10), kickoff: window.closesAt,
    created_at: new Date(now).toISOString(), updated_at: new Date(now).toISOString(),
  });
  await audit(store, user, "pick.create", { type: "match", id: match.id, label: `${match.home} – ${match.away}` }, { kind });
  return publicPick(row, match, result, now);
}

export async function removePick(user, pickId, { store = getAuthStore(), findMatch, now = Date.now() } = {}) {
  requirePremium(user, now);
  const rows = await store.listPicks(user.id);
  const row = rows.find((r) => String(r.id) === String(pickId));
  if (!row) throw new AuthError("Kayıt bulunamadı.", 404, "missing");
  const found = await findMatch(String(row.match_id));
  const window = pickWindow(found?.match || { date: row.match_date, time: String(row.kickoff || "").slice(11, 16) }, found?.result, now);
  if (!window.open || row.status !== "pending") throw new AuthError("Maç başladı veya sonuç kaynağı bekleniyor; bu kayıt artık değiştirilemez veya silinemez.", 409, "closed");
  await store.deletePick(row.id);
  await audit(store, user, "pick.delete", { type: "match", id: row.match_id, label: `${row.home} – ${row.away}` }, { kind: row.kind });
  return { ok: true };
}

/** Settles pending picks whose match result has arrived. Idempotent: a settled pick is never re-counted. */
export async function evaluatePending(rows, { store = getAuthStore(), findMatch, evaluate, now = Date.now() } = {}) {
  let changed = 0;
  for (const row of rows) {
    if (row.status !== "pending") continue;
    const found = await findMatch(String(row.match_id));
    const result = found?.result;
    if (!result || result.homeGoals == null || result.awayGoals == null || result.homeGoals === "" || result.awayGoals === "") continue;
    const verdict = isStructuredMarket(row.market) || row.kind !== "own" ? evaluate(row.market, found.match, result) : null;
    const status = verdict === true ? "won" : verdict === false ? "lost" : "void";
    const patch = { status, evaluated_at: new Date(now).toISOString(), home_goals: Number(result.homeGoals), away_goals: Number(result.awayGoals) };
    await store.updatePick(row.id, patch);
    Object.assign(row, patch);
    changed += 1;
  }
  return changed;
}

export async function listMyPicks(user, deps = {}) {
  const { store = getAuthStore(), findMatch, now = Date.now() } = deps;
  requirePremium(user, now);
  const rows = await store.listPicks(user.id);
  await evaluatePending(rows, deps);
  const out = [];
  for (const row of rows) {
    const found = row.status === "pending" ? await findMatch(String(row.match_id)) : null;
    out.push(publicPick(row, found?.match, found?.result, now));
  }
  return {
    picks: out,
    summary: {
      main: summarizePicks(rows.filter((r) => r.kind === "main")),
      risk: summarizePicks(rows.filter((r) => r.kind === "risk")),
      own: summarizePicks(rows.filter((r) => r.kind === "own")),
    },
  };
}

export async function picksForMatch(user, matchId, deps = {}) {
  const { store = getAuthStore(), findMatch, now = Date.now() } = deps;
  const found = await findMatch(String(matchId || ""));
  const window = pickWindow(found?.match, found?.result, now);
  if (!membershipOf(user, now).isPremium) return { premium: false, window, picks: [] };
  const rows = (await store.listPicks(user.id)).filter((r) => String(r.match_id) === String(matchId));
  await evaluatePending(rows, deps);
  return { premium: true, window, picks: rows.map((r) => publicPick(r, found?.match, found?.result, now)) };
}

/** Community pool: users' own forecasts measured on their own. Never mixed into MatchLens' model or its success rate. */
export async function communityStats(user, deps = {}) {
  const { store = getAuthStore(), now = Date.now() } = deps;
  requirePremium(user, now);
  const pending = (await store.listPendingPicks()).filter((r) => r.kind === "own").slice(0, 3000);
  await evaluatePending(pending, deps);
  const rows = await store.communityPicks();
  const byLeague = new Map();
  for (const r of rows) {
    const key = r.competition || "Diğer";
    const list = byLeague.get(key) || [];
    list.push(r);
    byLeague.set(key, list);
  }
  const family = (market) => {
    const parts = String(market || "").split(" + ");
    if (!isStructuredMarket(market)) return "Serbest metin";
    if (parts.length > 1) return "Birleşik";
    if (/^Skor/.test(parts[0])) return "Kesin skor";
    if (/^(MS1|MS2|Beraberlik)$/.test(parts[0])) return "Maç sonucu";
    if (/Üst|Alt/.test(parts[0])) return "Alt / Üst";
    return "Karşılıklı gol";
  };
  const byFamily = new Map();
  for (const r of rows) { const k = family(r.market); const list = byFamily.get(k) || []; list.push(r); byFamily.set(k, list); }
  return {
    contributors: new Set(rows.map((r) => String(r.user_id))).size,
    summary: summarizePicks(rows),
    byLeague: [...byLeague].map(([name, list]) => ({ name, ...summarizePicks(list) })).sort((a, b) => b.settled - a.settled),
    byFamily: [...byFamily].map(([name, list]) => ({ name, ...summarizePicks(list) })).sort((a, b) => b.settled - a.settled),
  };
}

/* ------------------------------------------------------------- Preferences */
export async function updatePreferences(user, input, { store = getAuthStore(), now = Date.now() } = {}) {
  requirePremium(user, now);
  const patch = {};
  if ("favoriteTeam" in input) patch.favorite_team = input.favoriteTeam ? String(input.favoriteTeam).trim().slice(0, 80) : null;
  if ("notifyMatchDay" in input) patch.notify_match_day = Boolean(input.notifyMatchDay);
  if ("followTeams" in input) patch.follow_teams = [...new Set(parseList(input.followTeams).map((t) => t.trim().slice(0, 80)).filter(Boolean))].slice(0, 30);
  if ("followLeagues" in input) patch.follow_leagues = [...new Set(parseList(input.followLeagues).map((t) => t.trim().slice(0, 80)).filter(Boolean))].slice(0, 20);
  const updated = await store.updateUser(user.id, patch);
  if ("favoriteTeam" in input) await audit(store, user, "account.favorite_team", { type: "user", id: user.id, label: user.email }, { team: patch.favorite_team });
  return updated;
}

/* ------------------------------------------------------------- Plan requests */
/**
 * Premium request. The price is chosen on the server from PREMIUM_PRICES by interface language (never sent by the
 * browser) and written to the audit log, so the amount the member saw and the recorded amount always match.
 */
export async function requestPremium(user, { store = getAuthStore(), now = Date.now(), locale = "tr" } = {}) {
  const price = premiumPriceFor(locale);
  const m = membershipOf(user, now);
  if (m.isAdmin) throw new AuthError("Yönetici hesapları zaten tüm özelliklere sahip.", 400);
  if (m.isPremium && !m.trial) throw new AuthError("Premium üyeliğin zaten etkin.", 400, "already");
  const open = await store.findOpenPlanRequest(user.id);
  if (open) return { request: open, already: true, price };
  const request = await store.addPlanRequest({ userId: user.id, userEmail: user.email, userName: user.name, source: "app" });
  await audit(store, user, "plan.request", { type: "user", id: user.id, label: user.email }, { amount: price.amount, currency: price.currency, interval: price.interval, locale: locale === "en" ? "en" : "tr" });
  return { request, price };
}

/* --------------------------------------------------------------- Admin ops */
const guardTarget = async (store, actor, targetId) => {
  const target = await store.findUserById(targetId);
  if (!target) throw new AuthError("Kullanıcı bulunamadı.", 404, "missing");
  return target;
};

export async function adminSetPlan(actor, targetId, { plan, duration = "1m" }, { store = getAuthStore(), now = Date.now() } = {}) {
  const target = await guardTarget(store, actor, targetId);
  if (!["premium", "free"].includes(plan)) throw new AuthError("Geçersiz plan.", 400);
  if (plan === "premium" && !(duration in PLAN_DURATIONS)) throw new AuthError("Geçersiz süre.", 400);
  const patch = plan === "premium"
    ? { plan: "premium", plan_source: "admin", plan_expires_at: addMonths(now, PLAN_DURATIONS[duration]) }
    : { plan: "free", plan_source: null, plan_expires_at: null };
  const before = membershipOf(target, now);
  const updated = await store.updateUser(target.id, patch);
  await audit(store, actor, "admin.user_plan", { type: "user", id: target.id, label: target.email }, { from: before.tier, to: plan, duration: plan === "premium" ? duration : null, expiresAt: patch.plan_expires_at });
  const open = await store.findOpenPlanRequest(target.id);
  if (open && plan === "premium") await store.updatePlanRequest(open.id, { status: "approved", resolvedBy: actor.email, note: `Plan panelden verildi (${duration}).` });
  return updated;
}

export async function adminSetBadges(actor, targetId, badges, { store = getAuthStore(), now = Date.now() } = {}) {
  const target = await guardTarget(store, actor, targetId);
  let clean;
  try { clean = cleanBadges(badges); } catch (error) { throw new AuthError(error.message, 400, "badges"); }
  if (clean.length && !membershipOf(target, now).isPremium) throw new AuthError("Özel rozetler yalnızca Premium ve yönetici hesaplarına takılabilir.", 400, "badges_plan");
  const updated = await store.updateUser(target.id, { badges: clean });
  await audit(store, actor, "admin.user_badges", { type: "user", id: target.id, label: target.email }, { from: parseList(target.badges), to: clean });
  return updated;
}

export async function adminDeleteUser(actor, targetId, { store = getAuthStore() } = {}) {
  const target = await guardTarget(store, actor, targetId);
  if (String(target.id) === String(actor.id)) throw new AuthError("Kendi hesabınızı silemezsiniz.", 400, "self");
  if (target.role === "admin" && target.status === "active" && (await store.countAdmins()) <= 1) throw new AuthError("Sistemde en az bir etkin yönetici kalmalı.", 400, "last_admin");
  await store.deleteUser(target.id);
  // Only the e-mail is kept in the audit trail, as the record of who removed which account.
  await audit(store, actor, "admin.user_delete", { type: "user", id: target.id, label: target.email }, { role: target.role });
  return { ok: true };
}

export async function adminResolvePlanRequest(actor, requestId, { action, duration = "1m" }, { store = getAuthStore(), now = Date.now() } = {}) {
  const request = await store.findPlanRequest(requestId);
  if (!request) throw new AuthError("Talep bulunamadı.", 404, "missing");
  if (request.status !== "open") throw new AuthError("Bu talep zaten sonuçlandırılmış.", 400, "resolved");
  if (action === "approve") {
    await adminSetPlan(actor, request.user_id, { plan: "premium", duration }, { store, now });
    await store.updatePlanRequest(request.id, { status: "approved", resolvedBy: actor.email, note: `Onaylandı (${duration}).` });
  } else if (action === "reject") {
    await store.updatePlanRequest(request.id, { status: "rejected", resolvedBy: actor.email });
    await audit(store, actor, "admin.plan_request_reject", { type: "user", id: request.user_id, label: request.user_email });
  } else throw new AuthError("Geçersiz işlem.", 400);
  return { ok: true };
}

/* ------------------------------------------------------- Match-day e-mails */
/**
 * Sends one invitation per Premium user per favourite-team match played today (Istanbul). The notification row is
 * written before sending, so overlapping runs never send twice; a failed send removes the row so a later run retries.
 */
export async function runMatchDayNotifications({ store = getAuthStore(), todayMatches, sameTeam, sendMail, origin = "", now = Date.now() } = {}) {
  const matches = await todayMatches(istanbulDay(now));
  const users = (await store.premiumUsersWithFavorite()).filter((u) => membershipOf(u, now).isPremium);
  let sent = 0, skipped = 0, failed = 0;
  for (const user of users) {
    for (const match of matches.filter((m) => sameTeam(m.home, user.favorite_team) || sameTeam(m.away, user.favorite_team))) {
      if (!pickWindow(match, null, now).open) { skipped += 1; continue; }
      const claimed = await store.addNotification({ userId: user.id, matchId: match.id, kind: "match_day" });
      if (!claimed) { skipped += 1; continue; }
      const link = `${String(origin).replace(/\/$/, "")}/analysis?id=${encodeURIComponent(String(match.id))}`;
      const ok = sendMail ? await sendMail({ to: user.email, name: user.name, team: user.favorite_team, match, link }).catch(() => false) : false;
      if (ok) sent += 1;
      else { failed += 1; await store.removeNotification({ userId: user.id, matchId: match.id, kind: "match_day" }); }
    }
  }
  return { users: users.length, matches: matches.length, sent, skipped, failed };
}
