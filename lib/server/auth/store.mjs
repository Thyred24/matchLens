// Account, audit, feedback and password-reset storage.
// Supabase (PostgREST, server-only secret key) is used when SUPABASE_URL and SUPABASE_SECRET_KEY are set;
// otherwise a local SQLite file (data/app.sqlite) keeps the records. The football tables are never touched.
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { membershipOf, parseList } from "../../plans.mjs";

export class AuthStoreError extends Error {
  constructor(message, { code = "store_error", setup = false } = {}) {
    super(message);
    this.name = "AuthStoreError";
    this.code = code;
    this.setup = setup;
  }
}

const nowIso = () => new Date().toISOString();
const PLAN_COLUMNS = "plan,plan_source,plan_expires_at,signup_plan,badges,favorite_team,notify_match_day,follow_teams,follow_leagues";
const USER_COLUMNS = `id,email,name,password_hash,role,status,session_version,created_at,updated_at,last_login_at,last_seen_at,${PLAN_COLUMNS}`;
const PUBLIC_USER_COLUMNS = `id,email,name,role,status,created_at,last_login_at,last_seen_at,${PLAN_COLUMNS}`;
const UPDATABLE = ["name", "password_hash", "role", "status", "session_version", "last_login_at", "last_seen_at", "plan", "plan_source", "plan_expires_at", "signup_plan", "badges", "favorite_team", "notify_match_day", "follow_teams", "follow_leagues"];
const JSON_FIELDS = ["badges", "follow_teams", "follow_leagues"];
const PICK_COLUMNS = "id,user_id,match_id,kind,market,label,note,competition,home,away,match_date,kickoff,model_p,created_at,updated_at,status,evaluated_at,home_goals,away_goals";
const cleanSearch = (value) => String(value || "").replace(/[,()*%\\"'`]/g, " ").trim().slice(0, 60);
const clampPage = (page) => Math.max(1, Math.min(10_000, Number.parseInt(page, 10) || 1));
const clampSize = (size, fallback = 20) => Math.max(5, Math.min(100, Number.parseInt(size, 10) || fallback));
const parseJson = (value) => { if (value == null || typeof value === "object") return value ?? null; try { return JSON.parse(value); } catch { return null; } };

export function toPublicUser(row) {
  if (!row) return null;
  return {
    id: String(row.id), email: row.email, name: row.name, role: row.role, status: row.status,
    createdAt: row.created_at || null, lastLoginAt: row.last_login_at || null, lastSeenAt: row.last_seen_at || null,
    plan: row.plan || "free", planSource: row.plan_source || null, planExpiresAt: row.plan_expires_at || null, signupPlan: row.signup_plan || "free",
    badges: parseList(row.badges), favoriteTeam: row.favorite_team || null, notifyMatchDay: row.notify_match_day == null ? true : Boolean(Number(row.notify_match_day) || row.notify_match_day === true),
    followTeams: parseList(row.follow_teams), followLeagues: parseList(row.follow_leagues),
    membership: membershipOf(row),
  };
}

/* ------------------------------------------------------------------ SQLite */

export const DEFAULT_AUTH_DATABASE_PATH = join(process.cwd(), "data", "app.sqlite");

function openSqlite(databasePath) {
  mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
      session_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT,
      last_seen_at TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS app_users_created_idx ON app_users (created_at);
    CREATE TABLE IF NOT EXISTS app_audit_log (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      actor_id TEXT,
      actor_email TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      target_label TEXT,
      details TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS app_audit_created_idx ON app_audit_log (created_at);
    CREATE TABLE IF NOT EXISTS app_feedback (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      user_id TEXT,
      user_email TEXT,
      kind TEXT NOT NULL CHECK (kind IN ('feedback','error','reset_request')),
      message TEXT NOT NULL,
      page TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
      resolved_at TEXT,
      resolved_by TEXT,
      meta TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS app_feedback_created_idx ON app_feedback (created_at);
    CREATE TABLE IF NOT EXISTS app_password_resets (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_by TEXT
    ) STRICT;
    CREATE TABLE IF NOT EXISTS app_unlocks (
      user_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      day TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, match_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS app_unlocks_day_idx ON app_unlocks (user_id, day);
    CREATE TABLE IF NOT EXISTS app_picks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('main','risk','own')),
      market TEXT NOT NULL,
      label TEXT,
      note TEXT,
      competition TEXT,
      home TEXT,
      away TEXT,
      match_date TEXT,
      kickoff TEXT,
      model_p REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','won','lost','void')),
      evaluated_at TEXT,
      home_goals INTEGER,
      away_goals INTEGER,
      UNIQUE (user_id, match_id, kind)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS app_picks_user_idx ON app_picks (user_id, match_date);
    CREATE INDEX IF NOT EXISTS app_picks_status_idx ON app_picks (status);
    CREATE TABLE IF NOT EXISTS app_plan_requests (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_email TEXT,
      user_name TEXT,
      source TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','approved','rejected')),
      resolved_at TEXT,
      resolved_by TEXT,
      note TEXT
    ) STRICT;
    CREATE TABLE IF NOT EXISTS app_notifications (
      user_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      PRIMARY KEY (user_id, match_id, kind)
    ) STRICT;
  `);
  // Additive migration for databases created before memberships existed.
  const have = new Set(db.prepare("PRAGMA table_info(app_users)").all().map((c) => c.name));
  const add = [
    ["plan", "TEXT NOT NULL DEFAULT 'free'"], ["plan_source", "TEXT"], ["plan_expires_at", "TEXT"], ["signup_plan", "TEXT NOT NULL DEFAULT 'free'"],
    ["badges", "TEXT NOT NULL DEFAULT '[]'"], ["favorite_team", "TEXT"], ["notify_match_day", "INTEGER NOT NULL DEFAULT 1"],
    ["follow_teams", "TEXT NOT NULL DEFAULT '[]'"], ["follow_leagues", "TEXT NOT NULL DEFAULT '[]'"],
  ];
  for (const [name, type] of add) if (!have.has(name)) db.exec(`ALTER TABLE app_users ADD COLUMN ${name} ${type}`);
  return db;
}

function sqliteStore(databasePath = process.env.APP_AUTH_DB_PATH || DEFAULT_AUTH_DATABASE_PATH) {
  let db;
  const conn = () => {
    if (!db) {
      try { db = openSqlite(databasePath); }
      catch (error) { throw new AuthStoreError(`Yerel hesap veritabanı açılamadı: ${error.message}`, { setup: true }); }
    }
    return db;
  };
  const where = (filters) => {
    const clauses = [], params = [];
    if (filters.role) { clauses.push("role = ?"); params.push(filters.role); }
    if (filters.status) { clauses.push("status = ?"); params.push(filters.status); }
    if (filters.plan === "premium") { clauses.push("role <> 'admin' AND plan = 'premium' AND (plan_expires_at IS NULL OR plan_expires_at > ?)"); params.push(nowIso()); }
    if (filters.plan === "free") { clauses.push("role <> 'admin' AND NOT (plan = 'premium' AND (plan_expires_at IS NULL OR plan_expires_at > ?))"); params.push(nowIso()); }
    const q = cleanSearch(filters.q).toLowerCase();
    if (q) { clauses.push("(lower(email) LIKE ? OR lower(name) LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }
    return { sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
  };
  return {
    backend: "sqlite",
    async countUsers() { return conn().prepare("SELECT COUNT(*) AS n FROM app_users").get().n; },
    async countAdmins() { return conn().prepare("SELECT COUNT(*) AS n FROM app_users WHERE role = 'admin' AND status = 'active'").get().n; },
    async findUserByEmail(email) { return conn().prepare(`SELECT ${USER_COLUMNS} FROM app_users WHERE email = ?`).get(email) || null; },
    async findUserById(id) { return conn().prepare(`SELECT ${USER_COLUMNS} FROM app_users WHERE id = ?`).get(String(id)) || null; },
    async createUser({ email, name, passwordHash, role = "user", plan = "free", planSource = null, planExpiresAt = null, signupPlan = "free" }) {
      const row = { id: randomUUID(), email, name, password_hash: passwordHash, role, status: "active", session_version: 1, created_at: nowIso(), updated_at: nowIso(), last_login_at: null, last_seen_at: null, plan, plan_source: planSource, plan_expires_at: planExpiresAt, signup_plan: signupPlan, badges: "[]", favorite_team: null, notify_match_day: 1, follow_teams: "[]", follow_leagues: "[]" };
      try {
        conn().prepare(`INSERT INTO app_users (${USER_COLUMNS}) VALUES (${USER_COLUMNS.split(",").map((c) => `$${c}`).join(",")})`).run(row);
      } catch (error) {
        if (/UNIQUE/i.test(error.message)) throw new AuthStoreError("Bu e-posta adresiyle kayıtlı bir hesap var.", { code: "duplicate" });
        throw error;
      }
      return row;
    },
    async updateUser(id, patch) {
      const entries = Object.entries(patch).filter(([key]) => UPDATABLE.includes(key)).map(([k, v]) => [k, JSON_FIELDS.includes(k) ? JSON.stringify(parseList(v)) : k === "notify_match_day" ? (v ? 1 : 0) : v]);
      if (!entries.length) return this.findUserById(id);
      entries.push(["updated_at", nowIso()]);
      conn().prepare(`UPDATE app_users SET ${entries.map(([k]) => `${k} = ?`).join(", ")} WHERE id = ?`).run(...entries.map(([, v]) => v), String(id));
      return this.findUserById(id);
    },
    async listUsers(filters = {}) {
      const page = clampPage(filters.page), size = clampSize(filters.pageSize);
      const { sql, params } = where(filters);
      const total = conn().prepare(`SELECT COUNT(*) AS n FROM app_users ${sql}`).get(...params).n;
      const rows = conn().prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM app_users ${sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, size, (page - 1) * size);
      return { rows, total, page, pageSize: size };
    },
    async userActivity() { return conn().prepare("SELECT id, role, status, created_at, last_login_at, last_seen_at, plan, plan_source, plan_expires_at, signup_plan FROM app_users").all(); },
    async deleteUser(id) {
      const d = conn(), uid = String(id);
      d.exec("BEGIN");
      try {
        for (const table of ["app_unlocks", "app_picks", "app_plan_requests", "app_notifications", "app_password_resets"]) d.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(uid);
        d.prepare("DELETE FROM app_users WHERE id = ?").run(uid);
        d.exec("COMMIT");
      } catch (error) { d.exec("ROLLBACK"); throw error; }
    },
    async premiumUsersWithFavorite() { return conn().prepare(`SELECT ${USER_COLUMNS} FROM app_users WHERE status = 'active' AND favorite_team IS NOT NULL AND notify_match_day = 1`).all(); },
    /* unlocks */
    async listUnlocks(userId) { return conn().prepare("SELECT match_id, day, created_at FROM app_unlocks WHERE user_id = ? ORDER BY created_at DESC").all(String(userId)); },
    async addUnlock({ userId, matchId, day }) { conn().prepare("INSERT OR IGNORE INTO app_unlocks (user_id, match_id, day, created_at) VALUES (?,?,?,?)").run(String(userId), String(matchId), day, nowIso()); },
    async countUnlocksForDay(userId, day) { return conn().prepare("SELECT COUNT(*) AS n FROM app_unlocks WHERE user_id = ? AND day = ?").get(String(userId), day).n; },
    /* picks */
    async findPick(userId, matchId, kind) { return conn().prepare(`SELECT ${PICK_COLUMNS} FROM app_picks WHERE user_id = ? AND match_id = ? AND kind = ?`).get(String(userId), String(matchId), kind) || null; },
    async insertPick(row) {
      const full = { id: randomUUID(), created_at: nowIso(), updated_at: nowIso(), status: "pending", evaluated_at: null, home_goals: null, away_goals: null, label: null, note: null, model_p: null, ...row };
      conn().prepare(`INSERT INTO app_picks (${PICK_COLUMNS}) VALUES (${PICK_COLUMNS.split(",").map((c) => `$${c}`).join(",")})`).run(full);
      return full;
    },
    async updatePick(id, patch) {
      const allowed = ["market", "label", "note", "model_p", "status", "evaluated_at", "home_goals", "away_goals", "updated_at"];
      const entries = Object.entries(patch).filter(([k]) => allowed.includes(k));
      if (!entries.length) return;
      conn().prepare(`UPDATE app_picks SET ${entries.map(([k]) => `${k} = ?`).join(", ")} WHERE id = ?`).run(...entries.map(([, v]) => v), String(id));
    },
    async deletePick(id) { conn().prepare("DELETE FROM app_picks WHERE id = ?").run(String(id)); },
    async listPicks(userId) { return conn().prepare(`SELECT ${PICK_COLUMNS} FROM app_picks WHERE user_id = ? ORDER BY match_date DESC, created_at DESC LIMIT 5000`).all(String(userId)); },
    async listPendingPicks() { return conn().prepare(`SELECT ${PICK_COLUMNS} FROM app_picks WHERE status = 'pending' LIMIT 20000`).all(); },
    async communityPicks() { return conn().prepare("SELECT match_id, competition, market, status, match_date, user_id FROM app_picks WHERE kind = 'own' LIMIT 50000").all(); },
    /* plan requests */
    async addPlanRequest(entry) {
      const row = { id: randomUUID(), created_at: nowIso(), user_id: String(entry.userId), user_email: entry.userEmail || null, user_name: entry.userName || null, source: entry.source || "app", status: "open", resolved_at: null, resolved_by: null, note: entry.note || null };
      conn().prepare("INSERT INTO app_plan_requests (id,created_at,user_id,user_email,user_name,source,status,resolved_at,resolved_by,note) VALUES ($id,$created_at,$user_id,$user_email,$user_name,$source,$status,$resolved_at,$resolved_by,$note)").run(row);
      return row;
    },
    async findOpenPlanRequest(userId) { return conn().prepare("SELECT * FROM app_plan_requests WHERE user_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1").get(String(userId)) || null; },
    async findPlanRequest(id) { return conn().prepare("SELECT * FROM app_plan_requests WHERE id = ?").get(String(id)) || null; },
    async listPlanRequests(filters = {}) {
      const page = clampPage(filters.page), size = clampSize(filters.pageSize);
      const sql = filters.status ? "WHERE status = ?" : "", params = filters.status ? [filters.status] : [];
      const total = conn().prepare(`SELECT COUNT(*) AS n FROM app_plan_requests ${sql}`).get(...params).n;
      const rows = conn().prepare(`SELECT * FROM app_plan_requests ${sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, size, (page - 1) * size);
      return { rows, total, page, pageSize: size };
    },
    async updatePlanRequest(id, { status, resolvedBy, note }) { conn().prepare("UPDATE app_plan_requests SET status = ?, resolved_at = ?, resolved_by = ?, note = COALESCE(?, note) WHERE id = ?").run(status, nowIso(), resolvedBy || null, note || null, String(id)); },
    /* notifications */
    async addNotification({ userId, matchId, kind }) { return conn().prepare("INSERT OR IGNORE INTO app_notifications (user_id, match_id, kind, sent_at) VALUES (?,?,?,?)").run(String(userId), String(matchId), kind, nowIso()).changes > 0; },
    async removeNotification({ userId, matchId, kind }) { conn().prepare("DELETE FROM app_notifications WHERE user_id = ? AND match_id = ? AND kind = ?").run(String(userId), String(matchId), kind); },
    async exportUsers() { return conn().prepare(`SELECT ${PUBLIC_USER_COLUMNS} FROM app_users ORDER BY created_at DESC LIMIT 20000`).all(); },
    async addAudit(entry) {
      const row = { id: randomUUID(), created_at: nowIso(), actor_id: entry.actorId || null, actor_email: entry.actorEmail || null, action: entry.action, target_type: entry.targetType || null, target_id: entry.targetId ? String(entry.targetId) : null, target_label: entry.targetLabel || null, details: entry.details ? JSON.stringify(entry.details) : null };
      conn().prepare("INSERT INTO app_audit_log (id,created_at,actor_id,actor_email,action,target_type,target_id,target_label,details) VALUES (?,?,?,?,?,?,?,?,?)").run(row.id, row.created_at, row.actor_id, row.actor_email, row.action, row.target_type, row.target_id, row.target_label, row.details);
      return row;
    },
    async listAudit(filters = {}) {
      const page = clampPage(filters.page), size = clampSize(filters.pageSize, 25);
      const clauses = [], params = [];
      if (filters.action) { clauses.push("action LIKE ?"); params.push(`${cleanSearch(filters.action)}%`); }
      const sql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
      const total = conn().prepare(`SELECT COUNT(*) AS n FROM app_audit_log ${sql}`).get(...params).n;
      const rows = conn().prepare(`SELECT * FROM app_audit_log ${sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, size, (page - 1) * size).map((row) => ({ ...row, details: parseJson(row.details) }));
      return { rows, total, page, pageSize: size };
    },
    async exportAudit() { return conn().prepare("SELECT * FROM app_audit_log ORDER BY created_at DESC LIMIT 20000").all().map((row) => ({ ...row, details: parseJson(row.details) })); },
    async addFeedback(entry) {
      const row = { id: randomUUID(), created_at: nowIso(), user_id: entry.userId || null, user_email: entry.userEmail || null, kind: entry.kind, message: entry.message, page: entry.page || null, status: "open", meta: entry.meta ? JSON.stringify(entry.meta) : null };
      conn().prepare("INSERT INTO app_feedback (id,created_at,user_id,user_email,kind,message,page,status,meta) VALUES (?,?,?,?,?,?,?,?,?)").run(row.id, row.created_at, row.user_id, row.user_email, row.kind, row.message, row.page, row.status, row.meta);
      return row;
    },
    async listFeedback(filters = {}) {
      const page = clampPage(filters.page), size = clampSize(filters.pageSize);
      const clauses = [], params = [];
      if (filters.kind) { clauses.push("kind = ?"); params.push(filters.kind); }
      if (filters.status) { clauses.push("status = ?"); params.push(filters.status); }
      const sql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
      const total = conn().prepare(`SELECT COUNT(*) AS n FROM app_feedback ${sql}`).get(...params).n;
      const rows = conn().prepare(`SELECT * FROM app_feedback ${sql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, size, (page - 1) * size).map((row) => ({ ...row, meta: parseJson(row.meta) }));
      return { rows, total, page, pageSize: size };
    },
    async feedbackCounts() { return conn().prepare("SELECT kind, status, COUNT(*) AS n FROM app_feedback GROUP BY kind, status").all(); },
    async exportFeedback() { return conn().prepare("SELECT * FROM app_feedback ORDER BY created_at DESC LIMIT 20000").all().map((row) => ({ ...row, meta: parseJson(row.meta) })); },
    async updateFeedback(id, { status, resolvedBy }) {
      conn().prepare("UPDATE app_feedback SET status = ?, resolved_at = ?, resolved_by = ? WHERE id = ?").run(status, status === "resolved" ? nowIso() : null, status === "resolved" ? resolvedBy || null : null, String(id));
      return conn().prepare("SELECT * FROM app_feedback WHERE id = ?").get(String(id)) || null;
    },
    async createReset({ tokenHash, userId, expiresAt, createdBy }) {
      conn().prepare("INSERT INTO app_password_resets (token_hash,user_id,created_at,expires_at,used_at,created_by) VALUES (?,?,?,?,NULL,?)").run(tokenHash, String(userId), nowIso(), expiresAt, createdBy || null);
    },
    async findReset(tokenHash) { return conn().prepare("SELECT * FROM app_password_resets WHERE token_hash = ?").get(tokenHash) || null; },
    async markResetUsed(tokenHash) { conn().prepare("UPDATE app_password_resets SET used_at = ? WHERE token_hash = ?").run(nowIso(), tokenHash); },
    async invalidateResets(userId) { conn().prepare("UPDATE app_password_resets SET used_at = COALESCE(used_at, ?) WHERE user_id = ?").run(nowIso(), String(userId)); },
    close() { db?.close(); db = undefined; },
  };
}

/* ---------------------------------------------------------------- Supabase */

function supabaseStore({ url, key }) {
  const base = url.replace(/\/$/, "");
  const SETUP_HINT = "Supabase hesap tabloları bulunamadı. supabase/auth-setup.sql dosyasını SQL Editor'da bir kez çalıştırın.";
  async function rest(path, { method = "GET", body, prefer, count = false } = {}) {
    // Same header style as app/api/cloud-data: the server-only secret key goes in the apikey header.
    const headers = { apikey: key, Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const preferences = [prefer, count ? "count=exact" : null].filter(Boolean);
    if (preferences.length) headers.Prefer = preferences.join(",");
    let response;
    try {
      response = await fetch(`${base}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    } catch {
      throw new AuthStoreError("Çevrim içi hesap veritabanına ulaşılamadı.");
    }
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const code = String(payload.code || "");
      if (code === "23505") throw new AuthStoreError("Bu e-posta adresiyle kayıtlı bir hesap var.", { code: "duplicate" });
      if (code === "42P01" || code === "PGRST205" || response.status === 404) throw new AuthStoreError(SETUP_HINT, { setup: true });
      throw new AuthStoreError(`Supabase HTTP ${response.status}${code ? ` (${code})` : ""}`);
    }
    const rows = response.status === 204 ? [] : await response.json().catch(() => []);
    let total = null;
    if (count) { const range = response.headers.get("content-range") || ""; const n = Number(range.split("/")[1]); total = Number.isFinite(n) ? n : rows.length; }
    return { rows: Array.isArray(rows) ? rows : [rows], total };
  }
  const eq = (value) => `eq.${encodeURIComponent(String(value))}`;
  const page = (filters, fallback = 20) => { const p = clampPage(filters.page), s = clampSize(filters.pageSize, fallback); return { p, s, q: `limit=${s}&offset=${(p - 1) * s}` }; };
  return {
    backend: "supabase",
    async countUsers() { return (await rest("app_users?select=id&limit=1", { count: true })).total; },
    async countAdmins() { return (await rest("app_users?select=id&role=eq.admin&status=eq.active&limit=1", { count: true })).total; },
    async findUserByEmail(email) { return (await rest(`app_users?select=${USER_COLUMNS}&email=${eq(email)}&limit=1`)).rows[0] || null; },
    async findUserById(id) { return (await rest(`app_users?select=${USER_COLUMNS}&id=${eq(id)}&limit=1`)).rows[0] || null; },
    async createUser({ email, name, passwordHash, role = "user", plan = "free", planSource = null, planExpiresAt = null, signupPlan = "free" }) {
      const row = { id: randomUUID(), email, name, password_hash: passwordHash, role, status: "active", session_version: 1, created_at: nowIso(), updated_at: nowIso(), plan, plan_source: planSource, plan_expires_at: planExpiresAt, signup_plan: signupPlan };
      return (await rest("app_users", { method: "POST", body: row, prefer: "return=representation" })).rows[0];
    },
    async updateUser(id, patch) {
      const body = Object.fromEntries(Object.entries(patch).filter(([k]) => UPDATABLE.includes(k)).map(([k, v]) => [k, JSON_FIELDS.includes(k) ? parseList(v) : k === "notify_match_day" ? Boolean(v) : v]));
      body.updated_at = nowIso();
      return (await rest(`app_users?id=${eq(id)}&select=${USER_COLUMNS}`, { method: "PATCH", body, prefer: "return=representation" })).rows[0] || null;
    },
    async listUsers(filters = {}) {
      const { p, s, q } = page(filters);
      const parts = [`select=${PUBLIC_USER_COLUMNS}`, "order=created_at.desc", q];
      if (filters.role) parts.push(`role=${eq(filters.role)}`);
      if (filters.status) parts.push(`status=${eq(filters.status)}`);
      if (filters.plan === "premium") parts.push("role=neq.admin", "plan=eq.premium", `or=${encodeURIComponent(`(plan_expires_at.is.null,plan_expires_at.gt.${nowIso()})`)}`);
      if (filters.plan === "free") parts.push("role=neq.admin", `or=${encodeURIComponent(`(plan.eq.free,plan_expires_at.lt.${nowIso()})`)}`);
      const search = filters.plan ? "" : cleanSearch(filters.q);
      if (search) parts.push(`or=${encodeURIComponent(`(email.ilike.*${search}*,name.ilike.*${search}*)`)}`);
      const { rows, total } = await rest(`app_users?${parts.join("&")}`, { count: true });
      return { rows, total, page: p, pageSize: s };
    },
    async userActivity() { return (await rest("app_users?select=id,role,status,created_at,last_login_at,last_seen_at,plan,plan_source,plan_expires_at,signup_plan&limit=20000")).rows; },
    async deleteUser(id) {
      for (const table of ["app_unlocks", "app_picks", "app_plan_requests", "app_notifications", "app_password_resets"]) await rest(`${table}?user_id=${eq(id)}`, { method: "DELETE", prefer: "return=minimal" });
      await rest(`app_users?id=${eq(id)}`, { method: "DELETE", prefer: "return=minimal" });
    },
    async premiumUsersWithFavorite() { return (await rest(`app_users?select=${USER_COLUMNS}&status=eq.active&favorite_team=not.is.null&notify_match_day=is.true&limit=20000`)).rows; },
    async listUnlocks(userId) { return (await rest(`app_unlocks?select=match_id,day,created_at&user_id=${eq(userId)}&order=created_at.desc&limit=5000`)).rows; },
    async addUnlock({ userId, matchId, day }) { await rest("app_unlocks?on_conflict=user_id,match_id", { method: "POST", body: { user_id: String(userId), match_id: String(matchId), day, created_at: nowIso() }, prefer: "resolution=ignore-duplicates,return=minimal" }); },
    async countUnlocksForDay(userId, day) { return (await rest(`app_unlocks?select=match_id&user_id=${eq(userId)}&day=${eq(day)}&limit=1`, { count: true })).total; },
    async findPick(userId, matchId, kind) { return (await rest(`app_picks?select=${PICK_COLUMNS}&user_id=${eq(userId)}&match_id=${eq(matchId)}&kind=${eq(kind)}&limit=1`)).rows[0] || null; },
    async insertPick(row) {
      const full = { id: randomUUID(), created_at: nowIso(), updated_at: nowIso(), status: "pending", evaluated_at: null, home_goals: null, away_goals: null, label: null, note: null, model_p: null, ...row };
      await rest("app_picks", { method: "POST", body: full, prefer: "return=minimal" });
      return full;
    },
    async updatePick(id, patch) {
      const allowed = ["market", "label", "note", "model_p", "status", "evaluated_at", "home_goals", "away_goals", "updated_at"];
      const body = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
      if (Object.keys(body).length) await rest(`app_picks?id=${eq(id)}`, { method: "PATCH", body, prefer: "return=minimal" });
    },
    async deletePick(id) { await rest(`app_picks?id=${eq(id)}`, { method: "DELETE", prefer: "return=minimal" }); },
    async listPicks(userId) { return (await rest(`app_picks?select=${PICK_COLUMNS}&user_id=${eq(userId)}&order=match_date.desc,created_at.desc&limit=5000`)).rows; },
    async listPendingPicks() { return (await rest(`app_picks?select=${PICK_COLUMNS}&status=eq.pending&limit=20000`)).rows; },
    async communityPicks() { return (await rest("app_picks?select=match_id,competition,market,status,match_date,user_id&kind=eq.own&limit=50000")).rows; },
    async addPlanRequest(entry) {
      const row = { id: randomUUID(), created_at: nowIso(), user_id: String(entry.userId), user_email: entry.userEmail || null, user_name: entry.userName || null, source: entry.source || "app", status: "open", resolved_at: null, resolved_by: null, note: entry.note || null };
      await rest("app_plan_requests", { method: "POST", body: row, prefer: "return=minimal" });
      return row;
    },
    async findOpenPlanRequest(userId) { return (await rest(`app_plan_requests?select=*&user_id=${eq(userId)}&status=eq.open&order=created_at.desc&limit=1`)).rows[0] || null; },
    async findPlanRequest(id) { return (await rest(`app_plan_requests?select=*&id=${eq(id)}&limit=1`)).rows[0] || null; },
    async listPlanRequests(filters = {}) {
      const { p, s, q } = page(filters);
      const parts = ["select=*", "order=created_at.desc", q];
      if (filters.status) parts.push(`status=${eq(filters.status)}`);
      const { rows, total } = await rest(`app_plan_requests?${parts.join("&")}`, { count: true });
      return { rows, total, page: p, pageSize: s };
    },
    async updatePlanRequest(id, { status, resolvedBy, note }) {
      const body = { status, resolved_at: nowIso(), resolved_by: resolvedBy || null };
      if (note) body.note = note;
      await rest(`app_plan_requests?id=${eq(id)}`, { method: "PATCH", body, prefer: "return=minimal" });
    },
    async addNotification({ userId, matchId, kind }) {
      const { rows } = await rest("app_notifications?on_conflict=user_id,match_id,kind", { method: "POST", body: { user_id: String(userId), match_id: String(matchId), kind, sent_at: nowIso() }, prefer: "resolution=ignore-duplicates,return=representation" });
      return rows.length > 0;
    },
    async removeNotification({ userId, matchId, kind }) { await rest(`app_notifications?user_id=${eq(userId)}&match_id=${eq(matchId)}&kind=${eq(kind)}`, { method: "DELETE", prefer: "return=minimal" }); },
    async exportUsers() { return (await rest(`app_users?select=${PUBLIC_USER_COLUMNS}&order=created_at.desc&limit=20000`)).rows; },
    async addAudit(entry) {
      const row = { id: randomUUID(), created_at: nowIso(), actor_id: entry.actorId || null, actor_email: entry.actorEmail || null, action: entry.action, target_type: entry.targetType || null, target_id: entry.targetId ? String(entry.targetId) : null, target_label: entry.targetLabel || null, details: entry.details || null };
      await rest("app_audit_log", { method: "POST", body: row, prefer: "return=minimal" });
      return row;
    },
    async listAudit(filters = {}) {
      const { p, s, q } = page(filters, 25);
      const parts = ["select=*", "order=created_at.desc", q];
      if (filters.action) parts.push(`action=like.${encodeURIComponent(`${cleanSearch(filters.action)}*`)}`);
      const { rows, total } = await rest(`app_audit_log?${parts.join("&")}`, { count: true });
      return { rows, total, page: p, pageSize: s };
    },
    async exportAudit() { return (await rest("app_audit_log?select=*&order=created_at.desc&limit=20000")).rows; },
    async addFeedback(entry) {
      const row = { id: randomUUID(), created_at: nowIso(), user_id: entry.userId || null, user_email: entry.userEmail || null, kind: entry.kind, message: entry.message, page: entry.page || null, status: "open", meta: entry.meta || null };
      await rest("app_feedback", { method: "POST", body: row, prefer: "return=minimal" });
      return row;
    },
    async listFeedback(filters = {}) {
      const { p, s, q } = page(filters);
      const parts = ["select=*", "order=created_at.desc", q];
      if (filters.kind) parts.push(`kind=${eq(filters.kind)}`);
      if (filters.status) parts.push(`status=${eq(filters.status)}`);
      const { rows, total } = await rest(`app_feedback?${parts.join("&")}`, { count: true });
      return { rows, total, page: p, pageSize: s };
    },
    async feedbackCounts() {
      const rows = (await rest("app_feedback?select=kind,status&limit=20000")).rows;
      const map = new Map();
      for (const row of rows) { const k = `${row.kind}|${row.status}`; map.set(k, (map.get(k) || 0) + 1); }
      return [...map].map(([k, n]) => { const [kind, status] = k.split("|"); return { kind, status, n }; });
    },
    async exportFeedback() { return (await rest("app_feedback?select=*&order=created_at.desc&limit=20000")).rows; },
    async updateFeedback(id, { status, resolvedBy }) {
      const body = { status, resolved_at: status === "resolved" ? nowIso() : null, resolved_by: status === "resolved" ? resolvedBy || null : null };
      return (await rest(`app_feedback?id=${eq(id)}`, { method: "PATCH", body, prefer: "return=representation" })).rows[0] || null;
    },
    async createReset({ tokenHash, userId, expiresAt, createdBy }) {
      await rest("app_password_resets", { method: "POST", body: { token_hash: tokenHash, user_id: String(userId), created_at: nowIso(), expires_at: expiresAt, used_at: null, created_by: createdBy || null }, prefer: "return=minimal" });
    },
    async findReset(tokenHash) { return (await rest(`app_password_resets?select=*&token_hash=${eq(tokenHash)}&limit=1`)).rows[0] || null; },
    async markResetUsed(tokenHash) { await rest(`app_password_resets?token_hash=${eq(tokenHash)}`, { method: "PATCH", body: { used_at: nowIso() }, prefer: "return=minimal" }); },
    async invalidateResets(userId) { await rest(`app_password_resets?user_id=${eq(userId)}&used_at=is.null`, { method: "PATCH", body: { used_at: nowIso() }, prefer: "return=minimal" }); },
    close() {},
  };
}

/* ----------------------------------------------------------------- Factory */

let singleton = null;
export function supabaseConfig() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  return url && key ? { url, key } : null;
}
export function getAuthStore() {
  if (singleton) return singleton;
  const config = supabaseConfig();
  singleton = config ? supabaseStore(config) : sqliteStore();
  return singleton;
}
export function createSqliteAuthStore(databasePath) { return sqliteStore(databasePath); }
