import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hashPassword, verifyPassword, signSession, verifySessionToken } from "../lib/server/auth/crypto.mjs";
import { createSqliteAuthStore } from "../lib/server/auth/store.mjs";
import {
  AuthError, adminResetLink, adminUpdateUser, changePassword, loginAccount, registerAccount,
  requestPasswordReset, resetPassword, resetRateLimits, userFromToken, issueSession,
} from "../lib/server/auth/service.mjs";
import { analyzeDataQuality, toCsv } from "../lib/server/admin-data.mjs";

const SECRET = "test-secret-that-is-definitely-longer-than-32-chars";

function freshStore() {
  const dir = mkdtempSync(join(tmpdir(), "matchlens-auth-"));
  const store = createSqliteAuthStore(join(dir, "app.sqlite"));
  return { store, cleanup: () => { store.close(); rmSync(dir, { recursive: true, force: true }); } };
}

test("passwords are salted scrypt hashes and verify only with the right password", async () => {
  const hash = await hashPassword("dogruParola123");
  assert.match(hash, /^scrypt\$/);
  assert.notEqual(hash, await hashPassword("dogruParola123"));
  assert.equal(await verifyPassword("dogruParola123", hash), true);
  assert.equal(await verifyPassword("yanlisParola123", hash), false);
});

test("session tokens reject tampering and expiry", () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  const token = signSession({ userId: "u1", sessionVersion: 2, expiresAt: exp }, SECRET);
  assert.deepEqual(verifySessionToken(token, SECRET), { userId: "u1", sessionVersion: 2, expiresAt: exp });
  assert.equal(verifySessionToken(token, `${SECRET}x`), null);
  assert.equal(verifySessionToken(`${token.slice(0, -2)}aa`, SECRET), null);
  assert.equal(verifySessionToken(signSession({ userId: "u1", sessionVersion: 1, expiresAt: 10 }, SECRET), SECRET), null);
});

test("first local account becomes admin, later accounts are regular users, duplicates are refused", async () => {
  resetRateLimits();
  const { store, cleanup } = freshStore();
  try {
    const first = await registerAccount({ name: "Ayşe Yılmaz", email: "Ayse@Example.com", password: "guvenliParola1" }, { store });
    const second = await registerAccount({ name: "Mehmet Kaya", email: "mehmet@example.com", password: "guvenliParola2" }, { store });
    assert.equal(first.role, "admin");
    assert.equal(first.email, "ayse@example.com");
    assert.equal(second.role, "user");
    await assert.rejects(registerAccount({ name: "Tekrar", email: "AYSE@example.com", password: "guvenliParola3" }, { store }), (e) => e instanceof AuthError && e.status === 409);
    await assert.rejects(registerAccount({ name: "Kısa", email: "k@example.com", password: "kisa" }, { store }), (e) => e.code === "password");
  } finally { cleanup(); }
});

test("login checks the password, disabled accounts cannot sign in, and sessions are revoked by version", async () => {
  resetRateLimits();
  const { store, cleanup } = freshStore();
  try {
    const admin = await registerAccount({ name: "Yönetici", email: "admin@example.com", password: "yoneticiParola1" }, { store });
    const user = await registerAccount({ name: "Kullanıcı", email: "user@example.com", password: "kullaniciParola1" }, { store });
    await assert.rejects(loginAccount({ email: "user@example.com", password: "yanlisParola1" }, { store }), (e) => e.status === 401);
    const logged = await loginAccount({ email: "USER@example.com", password: "kullaniciParola1" }, { store });
    const { token } = issueSession(logged, SECRET);
    assert.equal((await userFromToken(token, SECRET, { store }))?.id, user.id);

    await adminUpdateUser(admin, user.id, { status: "disabled" }, { store });
    assert.equal(await userFromToken(token, SECRET, { store }), null, "disabled user's session must stop working");
    await assert.rejects(loginAccount({ email: "user@example.com", password: "kullaniciParola1" }, { store }), (e) => e.status === 403);

    await assert.rejects(adminUpdateUser(admin, admin.id, { role: "user" }, { store }), (e) => e.code === "self");
    const audit = await store.listAudit({});
    assert.ok(audit.rows.some((row) => row.action === "admin.user_status" && row.details.to === "disabled"));
    assert.ok(audit.rows.every((row) => !JSON.stringify(row).includes("password_hash")));
  } finally { cleanup(); }
});

test("the last active admin cannot be demoted by another admin", async () => {
  resetRateLimits();
  const { store, cleanup } = freshStore();
  try {
    const admin = await registerAccount({ name: "Birinci", email: "a@example.com", password: "birinciParola1" }, { store });
    const other = await registerAccount({ name: "İkinci", email: "b@example.com", password: "ikinciParola1" }, { store });
    await adminUpdateUser(admin, other.id, { role: "admin" }, { store });
    const promoted = await store.findUserById(other.id);
    await adminUpdateUser(promoted, admin.id, { role: "user" }, { store });
    const demotedAdmin = await store.findUserById(admin.id);
    assert.equal(demotedAdmin.role, "user");
    await assert.rejects(adminUpdateUser({ ...demotedAdmin, role: "admin" }, other.id, { role: "user" }, { store }), (e) => e.code === "last_admin");
  } finally { cleanup(); }
});

test("password reset links work once, expire old sessions, and unknown e-mails reveal nothing", async () => {
  resetRateLimits();
  const { store, cleanup } = freshStore();
  try {
    const admin = await registerAccount({ name: "Yönetici", email: "admin@example.com", password: "yoneticiParola1" }, { store });
    const user = await registerAccount({ name: "Kullanıcı", email: "user@example.com", password: "kullaniciParola1" }, { store });
    const { token: oldSession } = issueSession(user, SECRET);
    assert.deepEqual(await requestPasswordReset({ email: "nobody@example.com" }, { origin: "http://x", store }), { delivered: false });
    await requestPasswordReset({ email: "user@example.com" }, { origin: "http://x", store });
    const queued = await store.listFeedback({ kind: "reset_request" });
    assert.equal(queued.total, 1, "without e-mail the request is queued for an administrator");

    const { link } = await adminResetLink(admin, user.id, { origin: "http://localhost:8765", store });
    const token = new URL(link).searchParams.get("token");
    await resetPassword({ token, password: "yeniParola1234" }, { store });
    await assert.rejects(resetPassword({ token, password: "baskaParola1234" }, { store }), (e) => e.code === "token");
    assert.equal(await userFromToken(oldSession, SECRET, { store }), null);
    assert.ok(await loginAccount({ email: "user@example.com", password: "yeniParola1234" }, { store }));
  } finally { cleanup(); }
});

test("changing the password requires the current one", async () => {
  resetRateLimits();
  const { store, cleanup } = freshStore();
  try {
    const user = await registerAccount({ name: "Kullanıcı", email: "user@example.com", password: "kullaniciParola1" }, { store });
    await assert.rejects(changePassword(user, { currentPassword: "yanlis", newPassword: "yeniParola1234" }, { store }), (e) => e.code === "credentials");
    const updated = await changePassword(user, { currentPassword: "kullaniciParola1", newPassword: "yeniParola1234" }, { store });
    assert.equal(updated.session_version, user.session_version + 1);
  } finally { cleanup(); }
});

test("data-quality report flags late, missing, duplicate and unmatched rows without changing them", () => {
  const keyOf = (name) => String(name).toLowerCase().replace(/[^a-z]/g, "");
  const rows = [
    { match_id: "a", competition: "Süper Lig", kickoff: "2026-11-01T19:00:00+03:00", status_code: "NS", status: "Planlandı", home: "Galatasaray", away: "Fenerbahce", home_goals: null, away_goals: null },
    { match_id: "b", competition: "Süper Lig", kickoff: "2026-11-02T19:00:00+03:00", status_code: "FT", status: "Tamamlandı", home: "Galatasaray", away: "Yeni Kulup", home_goals: null, away_goals: null },
    { match_id: "c", competition: "Süper Lig", kickoff: "2026-11-03T19:00:00+03:00", status_code: "FT", status: "Tamamlandı", home: "Galatasaray", away: "Fenerbahce", home_goals: 1, away_goals: 0 },
    { match_id: "d", competition: "Süper Lig", kickoff: "2026-11-03T21:00:00+03:00", status_code: "FT", status: "Tamamlandı", home: "Galatasaray", away: "Fenerbahce", home_goals: 1, away_goals: 0 },
  ];
  const snapshot = JSON.stringify(rows);
  const report = analyzeDataQuality(rows, { keyOf, knownKeys: new Set(["galatasaray", "fenerbahce"]), now: Date.parse("2026-11-05T00:00:00Z") });
  assert.equal(report.counts.late, 1);
  assert.equal(report.counts.missingScore, 1);
  assert.equal(report.counts.duplicate, 2);
  assert.deepEqual(report.unknownTeams.map((t) => t.name), ["Yeni Kulup"]);
  assert.equal(JSON.stringify(rows), snapshot);
});

test("CSV export neutralises spreadsheet formulas", () => {
  const csv = toCsv([{ a: "=HYPERLINK(1)", b: 'x,"y"' }], [["a", "A"], ["b", "B"]]);
  assert.ok(csv.includes("'=HYPERLINK(1)"));
  assert.ok(csv.includes('"x,""y"""'));
});
