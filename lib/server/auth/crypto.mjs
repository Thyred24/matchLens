// Password hashing and signed session tokens for MatchLens user accounts.
// Uses only Node's built-in crypto module; no secrets are ever sent to the client.
import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const SCRYPT = { N: 16384, r: 8, p: 1, keyLength: 64 };

export class AuthConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "AuthConfigError";
  }
}

function scrypt(password, salt, keyLength, options) {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(String(password), salt, SCRYPT.keyLength, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltText, keyText] = parts;
  const expected = Buffer.from(keyText, "base64");
  if (!expected.length) return false;
  const key = await scrypt(String(password), Buffer.from(saltText, "base64"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

const base64url = (buffer) => Buffer.from(buffer).toString("base64url");

let cachedSecret = null;
// The session secret comes from APP_SESSION_SECRET. For the local launcher (no .env file) a random
// secret is generated once and kept in data/.auth-secret, which is ignored by git.
export function getSessionSecret({ cwd = process.cwd() } = {}) {
  const fromEnv = process.env.APP_SESSION_SECRET;
  if (fromEnv && fromEnv.length >= 32) return fromEnv;
  if (fromEnv && fromEnv.length < 32) throw new AuthConfigError("APP_SESSION_SECRET en az 32 karakter olmalı.");
  if (cachedSecret) return cachedSecret;
  const file = join(cwd, "data", ".auth-secret");
  try {
    if (existsSync(file)) {
      const value = readFileSync(file, "utf8").trim();
      if (value.length >= 32) return (cachedSecret = value);
    }
    mkdirSync(dirname(file), { recursive: true });
    const value = randomBytes(48).toString("base64url");
    writeFileSync(file, value, { encoding: "utf8", mode: 0o600 });
    return (cachedSecret = value);
  } catch {
    throw new AuthConfigError("Oturum sırrı bulunamadı. APP_SESSION_SECRET ortam değişkenini ayarlayın.");
  }
}

export function signSession({ userId, sessionVersion, expiresAt }, secret) {
  const payload = base64url(JSON.stringify({ u: String(userId), v: Number(sessionVersion) || 1, e: Number(expiresAt) }));
  const signature = base64url(createHmac("sha256", secret).update(payload).digest());
  return `${payload}.${signature}`;
}

export function verifySessionToken(token, secret, now = Date.now()) {
  const [payload, signature, extra] = String(token || "").split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const provided = Buffer.from(signature, "base64url");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  if (!data || typeof data.u !== "string" || !Number.isFinite(data.e) || data.e <= Math.floor(now / 1000)) return null;
  return { userId: data.u, sessionVersion: Number(data.v) || 1, expiresAt: data.e };
}

export function createResetToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export function hashToken(token) {
  return createHash("sha256").update(String(token || "")).digest("hex");
}
