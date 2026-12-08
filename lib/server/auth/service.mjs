// Account business rules, kept free of Next.js imports so they can be unit tested with node:test.
import { createResetToken, hashPassword, hashToken, signSession, verifyPassword, verifySessionToken } from "./crypto.mjs";
import { AuthStoreError, getAuthStore, toPublicUser } from "./store.mjs";
import { TRIAL_DAYS, premiumPriceFor } from "../../plans.mjs";

export const SESSION_COOKIE = "ml_session";
export const SESSION_SHORT_SECONDS = 12 * 60 * 60;
export const SESSION_LONG_SECONDS = 30 * 24 * 60 * 60;
const RESET_SELF_MINUTES = 60;
const RESET_ADMIN_HOURS = 24;
const SEEN_THROTTLE_MS = 10 * 60 * 1000;

export class AuthError extends Error {
  constructor(message, status = 400, code = "invalid") {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

/* ------------------------------------------------------------- Validation */
export function normalizeEmail(value) { return String(value || "").trim().toLowerCase(); }
export function validateEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new AuthError("Geçerli bir e-posta adresi girin.", 400, "email");
  return email;
}
export function validateName(value) {
  const name = String(value || "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 60) throw new AuthError("Ad soyad 2–60 karakter olmalı.", 400, "name");
  return name;
}
export function validatePassword(value) {
  const password = String(value || "");
  if (password.length < 10) throw new AuthError("Parola en az 10 karakter olmalı.", 400, "password");
  if (password.length > 128) throw new AuthError("Parola en fazla 128 karakter olabilir.", 400, "password");
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(password) || !/\d/.test(password)) throw new AuthError("Parola en az bir harf ve bir rakam içermeli.", 400, "password");
  return password;
}
export const adminEmails = () => String(process.env.APP_ADMIN_EMAILS || "").split(",").map(normalizeEmail).filter(Boolean);
export const registrationOpen = () => String(process.env.APP_ALLOW_REGISTRATION ?? "true").toLowerCase() !== "false";

/* ------------------------------------------------------------ Rate limits */
const buckets = new Map();
export function rateLimit(key, { limit, windowMs }) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) { buckets.set(key, { count: 1, reset: now + windowMs }); return true; }
  bucket.count += 1;
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
  return bucket.count <= limit;
}
export function resetRateLimits() { buckets.clear(); }

/* ----------------------------------------------------------------- Audit */
export async function audit(store, actor, action, target = {}, details = null) {
  try {
    await store.addAudit({ actorId: actor?.id || null, actorEmail: actor?.email || null, action, targetType: target.type, targetId: target.id, targetLabel: target.label, details });
  } catch (error) {
    console.error("Audit log write failed:", action, error?.message);
  }
}

/* --------------------------------------------------------------- Session */
export function issueSession(user, secret, { remember = false } = {}) {
  const maxAge = remember ? SESSION_LONG_SECONDS : SESSION_SHORT_SECONDS;
  const expiresAt = Math.floor(Date.now() / 1000) + maxAge;
  return { token: signSession({ userId: user.id, sessionVersion: user.session_version, expiresAt }, secret), maxAge: remember ? maxAge : null };
}

export async function userFromToken(token, secret, { store = getAuthStore(), touch = true } = {}) {
  const session = verifySessionToken(token, secret);
  if (!session) return null;
  const user = await store.findUserById(session.userId);
  if (!user || user.status !== "active" || Number(user.session_version) !== session.sessionVersion) return null;
  if (touch) {
    const last = Date.parse(user.last_seen_at || 0) || 0;
    if (Date.now() - last > SEEN_THROTTLE_MS) {
      const seen = new Date().toISOString();
      store.updateUser(user.id, { last_seen_at: seen }).catch(() => {});
      user.last_seen_at = seen;
    }
  }
  return user;
}

/* ------------------------------------------------------------- Accounts */
let dummyHash = null;
const dummy = async () => (dummyHash ||= await hashPassword("matchlens-timing-guard-1"));

export async function registerAccount({ name, email, password, plan = "free" }, { store = getAuthStore(), now = Date.now(), locale = "tr" } = {}) {
  if (!registrationOpen()) throw new AuthError("Yeni hesap oluşturma şu anda kapalı.", 403, "closed");
  const cleanName = validateName(name), cleanEmail = validateEmail(email), cleanPassword = validatePassword(password);
  const signupPlan = plan === "premium" ? "premium" : "free";
  let role = adminEmails().includes(cleanEmail) ? "admin" : "user";
  // The local SQLite mode has no remote operator, so the very first account becomes the administrator.
  if (role === "user" && store.backend === "sqlite" && (await store.countAdmins()) === 0) role = "admin";
  // Every new account starts with a 7-day Premium trial; afterwards it falls back to the free plan automatically.
  const trialEnds = new Date(now + TRIAL_DAYS * 86_400_000).toISOString();
  const planFields = role === "admin" ? { plan: "free", planSource: null, planExpiresAt: null } : { plan: "premium", planSource: "trial", planExpiresAt: trialEnds };
  const user = await store.createUser({ email: cleanEmail, name: cleanName, passwordHash: await hashPassword(cleanPassword), role, ...planFields, signupPlan }).catch((error) => {
    if (error instanceof AuthStoreError && error.code === "duplicate") throw new AuthError(error.message, 409, "duplicate");
    throw error;
  });
  // The Premium price shown at sign-up depends on the interface language; record the server-side amount with it.
  const price = premiumPriceFor(locale);
  await audit(store, user, "auth.register", { type: "user", id: user.id, label: user.email }, { role, signupPlan, trialEnds: planFields.planExpiresAt, ...(signupPlan === "premium" ? { amount: price.amount, currency: price.currency } : {}) });
  if (signupPlan === "premium" && role !== "admin") {
    // No payment provider yet: a Premium sign-up opens a request that an administrator confirms after payment.
    await store.addPlanRequest({ userId: user.id, userEmail: user.email, userName: user.name, source: "signup" }).catch((error) => console.error("Plan request failed:", error?.message));
  }
  return user;
}

export async function loginAccount({ email, password }, { store = getAuthStore() } = {}) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !password) throw new AuthError("E-posta ve parola gerekli.", 400);
  if (!rateLimit(`login:${cleanEmail}`, { limit: 8, windowMs: 15 * 60 * 1000 })) throw new AuthError("Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.", 429, "rate");
  const user = await store.findUserByEmail(cleanEmail);
  const valid = user ? await verifyPassword(password, user.password_hash) : (await verifyPassword(password, await dummy()), false);
  if (!user || !valid) {
    if (user) await audit(store, null, "auth.login_failed", { type: "user", id: user.id, label: user.email });
    throw new AuthError("E-posta veya parola hatalı.", 401, "credentials");
  }
  if (user.status !== "active") throw new AuthError("Bu hesap yönetici tarafından devre dışı bırakıldı.", 403, "disabled");
  const patch = { last_login_at: new Date().toISOString(), last_seen_at: new Date().toISOString() };
  if (user.role !== "admin" && adminEmails().includes(cleanEmail)) {
    patch.role = "admin";
    await audit(store, user, "auth.admin_bootstrap", { type: "user", id: user.id, label: user.email }, { source: "APP_ADMIN_EMAILS" });
  }
  const updated = await store.updateUser(user.id, patch);
  await audit(store, updated, "auth.login", { type: "user", id: user.id, label: user.email });
  return updated;
}

export async function updateProfile(user, { name }, { store = getAuthStore() } = {}) {
  const updated = await store.updateUser(user.id, { name: validateName(name) });
  await audit(store, user, "account.profile", { type: "user", id: user.id, label: user.email }, { name: updated.name });
  return updated;
}

export async function changePassword(user, { currentPassword, newPassword }, { store = getAuthStore() } = {}) {
  if (!(await verifyPassword(currentPassword, user.password_hash))) throw new AuthError("Mevcut parola doğru değil.", 400, "credentials");
  const password = validatePassword(newPassword);
  const updated = await store.updateUser(user.id, { password_hash: await hashPassword(password), session_version: Number(user.session_version) + 1 });
  await store.invalidateResets(user.id);
  await audit(store, user, "account.password_change", { type: "user", id: user.id, label: user.email });
  return updated;
}

export async function createResetLink(user, { origin, createdBy = null, hours = null, store = getAuthStore() } = {}) {
  const { token, tokenHash } = createResetToken();
  const minutes = hours ? hours * 60 : RESET_SELF_MINUTES;
  await store.createReset({ tokenHash, userId: user.id, expiresAt: new Date(Date.now() + minutes * 60 * 1000).toISOString(), createdBy });
  return `${String(origin || "").replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
}

export async function requestPasswordReset({ email }, { origin, sendMail, store = getAuthStore() } = {}) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) throw new AuthError("E-posta adresinizi girin.", 400, "email");
  if (!rateLimit(`reset:${cleanEmail}`, { limit: 4, windowMs: 60 * 60 * 1000 })) return { delivered: false };
  const user = await store.findUserByEmail(cleanEmail);
  if (!user || user.status !== "active") return { delivered: false };
  let delivered = false;
  if (sendMail) {
    const link = await createResetLink(user, { origin, store });
    delivered = await sendMail({ to: user.email, name: user.name, link }).catch(() => false);
  }
  if (!delivered) {
    await store.addFeedback({ kind: "reset_request", message: "Parola sıfırlama talebi. E-posta servisi yapılandırılmadığı için yöneticinin sıfırlama bağlantısı oluşturması gerekiyor.", userId: user.id, userEmail: user.email, page: "/forgot-password" });
  }
  await audit(store, user, "auth.reset_request", { type: "user", id: user.id, label: user.email }, { emailed: delivered });
  return { delivered };
}

export async function resetPassword({ token, password }, { store = getAuthStore() } = {}) {
  const record = token ? await store.findReset(hashToken(token)) : null;
  if (!record || record.used_at || Date.parse(record.expires_at) <= Date.now()) throw new AuthError("Bu sıfırlama bağlantısı geçersiz veya süresi dolmuş.", 400, "token");
  const cleanPassword = validatePassword(password);
  const user = await store.findUserById(record.user_id);
  if (!user || user.status !== "active") throw new AuthError("Bu hesap için parola sıfırlanamıyor.", 400, "token");
  await store.markResetUsed(record.token_hash);
  await store.invalidateResets(user.id);
  const updated = await store.updateUser(user.id, { password_hash: await hashPassword(cleanPassword), session_version: Number(user.session_version) + 1 });
  await audit(store, user, "auth.password_reset", { type: "user", id: user.id, label: user.email });
  return updated;
}

/* ---------------------------------------------------------------- Admin */
export async function adminUpdateUser(actor, targetId, { role, status }, { store = getAuthStore() } = {}) {
  const target = await store.findUserById(targetId);
  if (!target) throw new AuthError("Kullanıcı bulunamadı.", 404, "missing");
  const patch = {};
  if (role !== undefined) {
    if (!["user", "admin"].includes(role)) throw new AuthError("Geçersiz rol.", 400);
    if (role !== target.role) patch.role = role;
  }
  if (status !== undefined) {
    if (!["active", "disabled"].includes(status)) throw new AuthError("Geçersiz hesap durumu.", 400);
    if (status !== target.status) patch.status = status;
  }
  if (!Object.keys(patch).length) return target;
  if (String(target.id) === String(actor.id) && (patch.role === "user" || patch.status === "disabled")) throw new AuthError("Kendi yönetici yetkinizi kaldıramaz veya hesabınızı devre dışı bırakamazsınız.", 400, "self");
  if (target.role === "admin" && target.status === "active" && (patch.role === "user" || patch.status === "disabled") && (await store.countAdmins()) <= 1) throw new AuthError("Sistemde en az bir etkin yönetici kalmalı.", 400, "last_admin");
  if (patch.status === "disabled" || patch.role) patch.session_version = Number(target.session_version) + 1;
  const updated = await store.updateUser(target.id, patch);
  const label = target.email;
  if (patch.role) await audit(store, actor, "admin.user_role", { type: "user", id: target.id, label }, { from: target.role, to: patch.role });
  if (patch.status) await audit(store, actor, "admin.user_status", { type: "user", id: target.id, label }, { from: target.status, to: patch.status });
  return updated;
}

export async function adminResetLink(actor, targetId, { origin, store = getAuthStore() } = {}) {
  const target = await store.findUserById(targetId);
  if (!target) throw new AuthError("Kullanıcı bulunamadı.", 404, "missing");
  if (target.status !== "active") throw new AuthError("Devre dışı hesap için sıfırlama bağlantısı oluşturulamaz.", 400);
  const link = await createResetLink(target, { origin, createdBy: actor.id, hours: RESET_ADMIN_HOURS, store });
  await audit(store, actor, "admin.reset_link", { type: "user", id: target.id, label: target.email }, { validHours: RESET_ADMIN_HOURS });
  return { link, validHours: RESET_ADMIN_HOURS };
}

export { toPublicUser };
