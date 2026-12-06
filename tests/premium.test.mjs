import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteAuthStore, toPublicUser } from "../lib/server/auth/store.mjs";
import { AuthError, registerAccount, resetRateLimits } from "../lib/server/auth/service.mjs";
import {
  adminDeleteUser, adminResolvePlanRequest, adminSetBadges, adminSetPlan, communityStats, evaluatePending, getEntitlements,
  listMyPicks, removePick, requestPremium, runMatchDayNotifications, savePick, unlockMatch,
} from "../lib/server/premium/service.mjs";
import { buildOwnMarket, istanbulDay, membershipOf, pickWindow, summarizePicks } from "../lib/plans.mjs";

// The real market evaluation from lib/football.js (loaded the same way as the existing model tests).
const data = JSON.parse(readFileSync(new URL("../lib/data.json", import.meta.url), "utf8"));
const source = readFileSync(new URL("../lib/football.js", import.meta.url), "utf8").replace('import data from "./data.json";', `const data = ${JSON.stringify(data)};`);
const football = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-05T09:00:00+03:00"); // Saturday morning in Istanbul
const TODAY = istanbulDay(NOW);

function freshStore() {
  const dir = mkdtempSync(join(tmpdir(), "matchlens-premium-"));
  const store = createSqliteAuthStore(join(dir, "app.sqlite"));
  return { store, cleanup: () => { store.close(); rmSync(dir, { recursive: true, force: true }); } };
}

const matches = new Map([
  ["sl-1", { id: "sl-1", date: TODAY, time: "20:00", competition: "Süper Lig", home: "Fenerbahçe", away: "Galatasaray", status: "Planlandı" }],
  ["sl-2", { id: "sl-2", date: TODAY, time: "17:00", competition: "Süper Lig", home: "Beşiktaş", away: "Trabzonspor", status: "Planlandı" }],
  ["sl-3", { id: "sl-3", date: TODAY, time: "19:00", competition: "Süper Lig", home: "Samsunspor", away: "Göztepe", status: "Planlandı" }],
  ["sl-4", { id: "sl-4", date: TODAY, time: "21:00", competition: "Süper Lig", home: "Kasımpaşa", away: "Rizespor", status: "Planlandı" }],
  ["sl-tomorrow", { id: "sl-tomorrow", date: istanbulDay(NOW + DAY), time: "20:00", competition: "Süper Lig", home: "Alanyaspor", away: "Antalyaspor", status: "Planlandı" }],
  ["pl-1", { id: "pl-1", date: TODAY, time: "18:30", competition: "Premier League", home: "Arsenal", away: "Chelsea", status: "Planlandı" }],
  ["early", { id: "early", date: TODAY, time: "08:00", competition: "Süper Lig", home: "Konyaspor", away: "Sivasspor", status: "Planlandı" }],
]);
const results = new Map();
const findMatch = async (id) => (matches.has(id) ? { match: matches.get(id), result: results.get(id) || null } : null);
const forecastFor = async () => ({ main: { market: "MS1", p: 0.61 }, risk: { market: "MS1 + 2.5 Üst", p: 0.34 } });
const deps = (store, now = NOW) => ({ store, findMatch, forecastFor, evaluate: football.evaluateMarket, now });

async function makeUser(store, overrides = {}, plan = "free") {
  resetRateLimits();
  // Seed an admin first so later sign-ups are ordinary members (SQLite promotes the very first account).
  if ((await store.countAdmins()) === 0) await registerAccount({ name: "Yönetici", email: "admin@test.local", password: "parola12345" }, { store, now: NOW });
  const user = await registerAccount({ name: "Üye Kişi", email: `u${Math.random().toString(36).slice(2)}@test.local`, password: "parola12345", plan, ...overrides }, { store, now: NOW });
  return user;
}

test("new accounts start as members with a 7-day Premium trial", async () => {
  const { store, cleanup } = freshStore();
  try {
    const free = await makeUser(store);
    const m = membershipOf(free, NOW);
    assert.equal(free.role, "user");
    assert.equal(m.isPremium, true);
    assert.equal(m.trial, true);
    assert.equal(m.badge, "Üye", "free sign-up keeps the Üye badge during the trial");
    assert.equal(m.daysLeft, 7);
    assert.equal(membershipOf(free, NOW + 8 * DAY).isPremium, false, "trial expires after 7 days");
    const premium = await makeUser(store, {}, "premium");
    assert.equal(membershipOf(premium, NOW).badge, "Premium");
    const requests = await store.listPlanRequests({ status: "open" });
    assert.equal(requests.total, 1, "a Premium sign-up opens a request for the administrator");
    assert.equal(toPublicUser(premium).membership.badge, "Premium");
  } finally { cleanup(); }
});

test("free plan: 3 unlocks per day, only today's Süper Lig matches", async () => {
  const { store, cleanup } = freshStore();
  try {
    const user = await makeUser(store);
    const later = NOW + 8 * DAY; // trial over
    const sameDay = { ...deps(store), now: NOW };
    const freeUser = { ...user, plan_expires_at: new Date(NOW - 1000).toISOString() };
    await assert.rejects(unlockMatch(freeUser, "pl-1", sameDay), (e) => e instanceof AuthError && /Süper Lig/.test(e.message));
    await assert.rejects(unlockMatch(freeUser, "sl-tomorrow", sameDay), /bugün/);
    for (const id of ["sl-1", "sl-2", "sl-3"]) assert.equal((await unlockMatch(freeUser, id, sameDay)).unlocked, true);
    assert.equal((await unlockMatch(freeUser, "sl-1", sameDay)).already, true, "re-opening an unlocked match is free");
    await assert.rejects(unlockMatch(freeUser, "sl-4", sameDay), (e) => e.status === 429);
    const ent = await getEntitlements(freeUser, { store, now: NOW });
    assert.equal(ent.remaining, 0);
    assert.deepEqual(new Set(ent.unlockedIds), new Set(["sl-1", "sl-2", "sl-3"]));
    assert.ok(later > NOW);
  } finally { cleanup(); }
});

test("picks: Premium only, separate records, closed at kickoff", async () => {
  const { store, cleanup } = freshStore();
  try {
    const user = await makeUser(store);
    const expired = { ...user, plan_expires_at: new Date(NOW - 1000).toISOString() };
    await assert.rejects(savePick(expired, { matchId: "sl-1", kind: "main" }, deps(store)), (e) => e.code === "premium");
    const main = await savePick(user, { matchId: "sl-1", kind: "main" }, deps(store));
    const risk = await savePick(user, { matchId: "sl-1", kind: "risk" }, deps(store));
    assert.equal(main.market, "MS1");
    assert.equal(main.label, "Fenerbahçe kazanır");
    assert.equal(risk.market, "MS1 + 2.5 Üst");
    assert.notEqual(main.id, risk.id, "main and hard alternative are two separate selections");
    const again = await savePick(user, { matchId: "sl-1", kind: "main" }, deps(store));
    assert.equal(again.id, main.id, "saving the same MatchLens pick twice does not duplicate it");
    const own = await savePick(user, { matchId: "sl-1", kind: "own", own: { result: "MS2", total: "2.5 Alt" }, note: "Deplasman savunması iyi" }, deps(store));
    assert.equal(own.market, "MS2 + 2.5 Alt");
    assert.equal(own.note, "Deplasman savunması iyi");
    // Kickoff already passed (08:00 match at 09:00) → closed.
    await assert.rejects(savePick(user, { matchId: "early", kind: "main" }, deps(store)), (e) => e.code === "closed" && /sonuç kaynağı bekleniyor/.test(e.message));
    // After kickoff of sl-1 nothing can be changed or deleted.
    const afterKickoff = deps(store, Date.parse(`${TODAY}T20:01:00+03:00`));
    await assert.rejects(savePick(user, { matchId: "sl-1", kind: "own", text: "değiştirdim" }, afterKickoff), (e) => e.code === "closed");
    await assert.rejects(removePick(user, own.id, afterKickoff), (e) => e.code === "closed");
    // Before kickoff an own pick can be removed.
    const extra = await savePick(user, { matchId: "sl-2", kind: "own", text: "Beşiktaş gol atar" }, deps(store));
    assert.deepEqual(await removePick(user, extra.id, deps(store)), { ok: true });
  } finally { cleanup(); }
});

test("settling: combined picks need every leg, pending stays out of the rate, no double counting", async () => {
  const { store, cleanup } = freshStore();
  try {
    const user = await makeUser(store);
    await savePick(user, { matchId: "sl-1", kind: "main" }, deps(store));
    await savePick(user, { matchId: "sl-1", kind: "risk" }, deps(store));
    await savePick(user, { matchId: "sl-1", kind: "own", text: "Serbest yorum" }, deps(store));
    await savePick(user, { matchId: "sl-2", kind: "main" }, deps(store));
    results.set("sl-1", { matchId: "sl-1", homeGoals: 2, awayGoals: 0 }); // MS1 ✓, 2.5 Üst ✗
    const later = deps(store, Date.parse(`${TODAY}T23:00:00+03:00`));
    const first = await listMyPicks(user, later);
    const byKind = Object.fromEntries(first.picks.filter((p) => p.matchId === "sl-1").map((p) => [p.kind, p.status]));
    assert.deepEqual(byKind, { main: "won", risk: "lost", own: "void" });
    assert.equal(first.summary.main.won, 1);
    assert.equal(first.summary.main.pending, 1, "sl-2 has no result yet");
    assert.equal(first.summary.main.rate, 1, "pending picks are not part of the rate");
    assert.equal(first.summary.main.enough, false, "small samples are flagged");
    assert.equal(first.summary.risk.rate, 0);
    const second = await listMyPicks(user, later);
    assert.equal(second.summary.main.settled, 1, "re-reading results does not count a pick twice");
    assert.equal(await evaluatePending(await store.listPicks(user.id), later), 0);
    results.delete("sl-1");
  } finally { cleanup(); }
});

test("community pool counts only users' own picks", async () => {
  const { store, cleanup } = freshStore();
  try {
    const a = await makeUser(store), b = await makeUser(store);
    await savePick(a, { matchId: "sl-3", kind: "own", own: { result: "MS1" } }, deps(store));
    await savePick(b, { matchId: "sl-3", kind: "own", own: { result: "MS2" } }, deps(store));
    await savePick(b, { matchId: "sl-3", kind: "main" }, deps(store));
    results.set("sl-3", { matchId: "sl-3", homeGoals: 1, awayGoals: 0 });
    const stats = await communityStats(a, deps(store, NOW + DAY));
    assert.equal(stats.contributors, 2);
    assert.equal(stats.summary.total, 2, "MatchLens picks are not in the community pool");
    assert.equal(stats.summary.won, 1);
    assert.equal(stats.summary.lost, 1);
    results.delete("sl-3");
  } finally { cleanup(); }
});

test("admin: grant/revoke Premium, badges limited to 2 for Premium accounts, delete", async () => {
  const { store, cleanup } = freshStore();
  try {
    const user = await makeUser(store);
    const admin = await store.findUserByEmail("admin@test.local");
    const later = NOW + 30 * DAY;
    let updated = await adminSetPlan(admin, user.id, { plan: "free" }, { store, now: NOW });
    assert.equal(membershipOf(updated, NOW).isPremium, false);
    await assert.rejects(adminSetBadges(admin, user.id, ["Kurucu Üye"], { store, now: NOW }), (e) => e.code === "badges_plan");
    updated = await adminSetPlan(admin, user.id, { plan: "premium", duration: "3m" }, { store, now: NOW });
    assert.equal(membershipOf(updated, later).badge, "Premium");
    await assert.rejects(adminSetBadges(admin, user.id, ["Kurucu Üye", "Erken Destekçi", "Fikir Ortağı"], { store, now: NOW }), /En fazla 2/);
    updated = await adminSetBadges(admin, user.id, ["Kurucu Üye", "Erken Destekçi"], { store, now: NOW });
    assert.deepEqual(membershipOf(updated, NOW).extraBadges, ["Kurucu Üye", "Erken Destekçi"]);
    await assert.rejects(adminDeleteUser(admin, admin.id, { store }), (e) => e.code === "self");
    await adminDeleteUser(admin, user.id, { store });
    assert.equal(await store.findUserById(user.id), null);
    const log = await store.listAudit({});
    assert.ok(log.rows.some((r) => r.action === "admin.user_delete"));
  } finally { cleanup(); }
});

test("plan requests: one open request per user, approval grants Premium", async () => {
  const { store, cleanup } = freshStore();
  try {
    const user = await makeUser(store);
    const admin = await store.findUserByEmail("admin@test.local");
    const first = await requestPremium(user, { store, now: NOW });
    const second = await requestPremium(user, { store, now: NOW });
    assert.equal(second.already, true);
    await adminResolvePlanRequest(admin, first.request.id, { action: "approve", duration: "1m" }, { store, now: NOW });
    const after = await store.findUserById(user.id);
    const m = membershipOf(after, NOW + 20 * DAY);
    assert.equal(m.badge, "Premium");
    assert.equal(m.trial, false);
    await assert.rejects(adminResolvePlanRequest(admin, first.request.id, { action: "reject" }, { store }), (e) => e.code === "resolved");
  } finally { cleanup(); }
});

test("match-day e-mails go once to Premium fans of a team playing today", async () => {
  const { store, cleanup } = freshStore();
  try {
    const fan = await makeUser(store);
    await store.updateUser(fan.id, { favorite_team: "Fenerbahçe" });
    const expired = await makeUser(store);
    await store.updateUser(expired.id, { favorite_team: "Fenerbahçe", plan_expires_at: new Date(NOW - 1000).toISOString() });
    const sent = [];
    const run = () => runMatchDayNotifications({ store, todayMatches: async () => [...matches.values()].filter((m) => m.date === TODAY), sameTeam: (a, b) => a === b, sendMail: async (msg) => { sent.push(msg); return true; }, origin: "https://matchlens.test", now: NOW });
    const first = await run();
    assert.equal(first.sent, 1);
    assert.equal(sent[0].to, fan.email);
    assert.match(sent[0].link, /analysis\?id=sl-1$/);
    assert.equal((await run()).sent, 0, "never sent twice for the same match");
  } finally { cleanup(); }
});

test("pick window rules and helpers", () => {
  const m = { id: "x", date: TODAY, time: "20:00", status: "Planlandı" };
  assert.equal(pickWindow(m, null, NOW).open, true);
  assert.equal(pickWindow({ ...m, status: "Canlı" }, null, NOW).open, false);
  assert.equal(pickWindow(m, { homeGoals: 1, awayGoals: 1 }, NOW).open, false);
  assert.equal(pickWindow({ ...m, time: "" }, null, NOW).open, false, "unknown kickoff on match day is treated as possibly started");
  assert.equal(buildOwnMarket({ result: "MS1", total: "2.5 Üst", btts: "KG Var" }), "MS1 + 2.5 Üst + KG Var");
  assert.equal(buildOwnMarket({ result: "MS1", score: "2-1" }), "Skor 2-1");
  assert.deepEqual(summarizePicks([{ status: "won" }, { status: "pending" }, { status: "void" }]), { won: 1, lost: 0, settled: 1, pending: 1, voided: 1, total: 3, rate: 1, enough: false });
});
