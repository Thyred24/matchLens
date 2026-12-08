// MatchLens membership rules shared by server, client and tests. Pure functions, no imports.
// The server is the source of truth for every decision; the client uses the same rules only to draw the UI.

// Premium price per interface language. Each price is defined on its own; one is never converted into the other.
// Every screen, the plan request API and its audit record read the price from here.
export const PREMIUM_PRICES = Object.freeze({
  tr: Object.freeze({ amount: 99, currency: "TRY", interval: "month" }),
  en: Object.freeze({ amount: 1.99, currency: "USD", interval: "month" }),
});
export const PREMIUM_PRICE_TRY = PREMIUM_PRICES.tr.amount;
/** Premium price for an interface language ("tr" default, "en"). */
export const premiumPriceFor = (locale) => PREMIUM_PRICES[locale === "en" ? "en" : "tr"];
export const TRIAL_DAYS = 7;
export const FREE_DAILY_UNLOCKS = 3;
export const FREE_COMPETITION = "Süper Lig";
export const MAX_EXTRA_BADGES = 2;
export const EXTRA_BADGES = ["Kurucu Üye", "Erken Destekçi", "Beta Katılımcısı", "Topluluk Elçisi", "Fikir Ortağı", "MatchLens Onur Üyesi"];
export const PLAN_DURATIONS = { "1m": 1, "3m": 3, "6m": 6, "12m": 12, unlimited: null };
export const MIN_RATED_PICKS = 10; // below this many settled picks a success rate is shown with a "not enough data" warning

// Plan feature lists are user-facing text and live in lib/i18n/messages/plans.mjs.

const time = (value) => { const t = Date.parse(value || ""); return Number.isFinite(t) ? t : null; };

/** Istanbul calendar day (YYYY-MM-DD) for a Date or timestamp. */
export function istanbulDay(now = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

/**
 * Membership snapshot for a stored user row or public user object.
 * tier: "admin" | "premium" | "free". `badge` is the visible membership badge (Yönetici / Premium / Üye).
 */
export function membershipOf(user, now = Date.now()) {
  if (!user) return { tier: "free", isPremium: false, isAdmin: false, badge: "Üye", trial: false, expiresAt: null, daysLeft: null, extraBadges: [] };
  const plan = user.plan ?? "free";
  const source = user.plan_source ?? user.planSource ?? null;
  const expires = user.plan_expires_at ?? user.planExpiresAt ?? null;
  const signup = user.signup_plan ?? user.signupPlan ?? "free";
  const isAdmin = user.role === "admin";
  const expiresTs = time(expires);
  const active = plan === "premium" && (expiresTs === null || expiresTs > now);
  // Administrators have full access permanently: no trial, no expiry, no upgrade prompts.
  const trial = !isAdmin && active && source === "trial";
  const daysLeft = !isAdmin && active && expiresTs !== null ? Math.max(0, Math.ceil((expiresTs - now) / 86_400_000)) : null;
  const isPremium = isAdmin || active;
  // Trial users who chose the free plan at sign-up keep the "Üye" badge while enjoying Premium for 7 days.
  const badge = isAdmin ? "Yönetici" : active && !(trial && signup !== "premium") ? "Premium" : "Üye";
  const raw = parseList(user.badges);
  const extraBadges = isPremium ? raw.filter((b) => EXTRA_BADGES.includes(b)).slice(0, MAX_EXTRA_BADGES) : [];
  return { tier: isAdmin ? "admin" : active ? "premium" : "free", isPremium, isAdmin, badge, trial, expiresAt: !isAdmin && active ? expires : null, daysLeft, source: !isAdmin && active ? source : null, extraBadges };
}

export function parseList(value) {
  if (Array.isArray(value)) return value.map(String);
  if (!value) return [];
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed.map(String) : []; } catch { return []; }
}

export function cleanBadges(list) {
  const unique = [...new Set(parseList(list).filter((b) => EXTRA_BADGES.includes(b)))];
  if (unique.length > MAX_EXTRA_BADGES) throw new Error(`En fazla ${MAX_EXTRA_BADGES} özel rozet takılabilir.`);
  return unique;
}

/** Adds `months` calendar months to a date (null months = no expiry). */
export function addMonths(from, months) {
  if (months == null) return null;
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

const FINISHED = /tamamland|bitti|ertelendi|iptal|canlı|devre|uzatma|penalt|yarıda|askıya/i;

/** Kickoff instant (ms) in Istanbul time; null when the date is unknown. Unknown time → start of the match day. */
export function kickoffTime(match) {
  const date = String(match?.date || match?.kickoff || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const t = String(match?.time || String(match?.kickoff || "").slice(11, 16) || "");
  const hhmm = /^\d{2}:\d{2}$/.test(t) ? t : "00:00";
  return Date.parse(`${date}T${hhmm}:00+03:00`);
}

/**
 * Whether new personal picks may be saved for a match. Picks close at kickoff, when a result exists, when the
 * match status says it has started/finished, or when the kickoff time is unknown and the match day has begun.
 * "Sonuç kaynağı bekleniyor" (kickoff passed, no result yet) is therefore always closed — it never extends the window.
 */
export function pickWindow(match, result, now = Date.now()) {
  if (!match) return { open: false, reason: "Maç bulunamadı." };
  const hasResult = result && result.homeGoals != null && result.awayGoals != null && result.homeGoals !== "" && result.awayGoals !== "";
  if (hasResult || (match.homeGoals != null && match.homeGoals !== "" && match.awayGoals != null && match.awayGoals !== "")) return { open: false, reason: "Maç sonuçlandı; bu maç için yeni tahmin kaydedilemez.", state: "finished" };
  if (FINISHED.test(String(match.status || ""))) return { open: false, reason: "Maç başladı veya sonuç kaynağı bekleniyor; bu maç için yeni tahmin kaydedilemez.", state: "started" };
  const kickoff = kickoffTime(match);
  if (kickoff === null) return { open: false, reason: "Maç saati bilinmiyor; tahmin kaydı açılamaz.", state: "unknown" };
  if (now >= kickoff) return { open: false, reason: "Maç başladı veya sonuç kaynağı bekleniyor; bu maç için yeni tahmin kaydedilemez.", state: "started" };
  return { open: true, reason: "", closesAt: new Date(kickoff).toISOString() };
}

/** Free users may unlock only today's Süper Lig matches. */
export function unlockEligible(match, now = Date.now()) {
  if (!match) return { ok: false, reason: "Maç bulunamadı." };
  if (match.competition !== FREE_COMPETITION) return { ok: false, reason: `Ücretsiz planda yalnızca ${FREE_COMPETITION} maçları açılabilir.` };
  if (String(match.date || match.kickoff || "").slice(0, 10) !== istanbulDay(now)) return { ok: false, reason: `Ücretsiz planda yalnızca bugün oynanacak ${FREE_COMPETITION} maçları açılabilir.` };
  return { ok: true };
}

/** Client helper: can this viewer see the analysis of `match`? */
export function canViewAnalysis(membership, match, unlockedIds) {
  if (membership?.isPremium) return true;
  if (!match) return false;
  return unlockedIds?.has ? unlockedIds.has(String(match.id)) : Array.isArray(unlockedIds) && unlockedIds.includes(String(match.id));
}

/* ------------------------------------------------------------- Own picks */
export const OWN_RESULT = [["MS1", "Ev sahibi kazanır"], ["Beraberlik", "Beraberlik"], ["MS2", "Deplasman kazanır"]];
export const OWN_TOTALS = ["1.5 Üst", "1.5 Alt", "2.5 Üst", "2.5 Alt", "3.5 Üst", "3.5 Alt"];
export const OWN_BTTS = ["KG Var", "KG Yok"];

/** Builds an evaluable market string ("MS1 + 2.5 Üst") from builder choices. Exact score overrides everything. */
export function buildOwnMarket({ result, total, btts, score } = {}) {
  if (score && /^\d{1,2}-\d{1,2}$/.test(String(score).trim())) return `Skor ${String(score).trim()}`;
  return [result, total, btts].filter(Boolean).join(" + ");
}

const MARKET_PART = /^(MS1|MS2|Beraberlik|(?:1\.5|2\.5|3\.5|4\.5) (?:Üst|Alt)|KG Var|KG Yok|Skor \d{1,2}-\d{1,2})$/;
export function isStructuredMarket(market) {
  const parts = String(market || "").split(" + ");
  return parts.length > 0 && parts.length <= 3 && parts.every((p) => MARKET_PART.test(p));
}

/** Readable label for a market using team names (MS1 → "Fenerbahçe kazanır"). */
export function readableMarket(market, match) {
  return String(market || "").split(" + ").map((part) => {
    if (part === "MS1") return `${match?.home || "Ev sahibi"} kazanır`;
    if (part === "MS2") return `${match?.away || "Deplasman"} kazanır`;
    if (part === "Beraberlik") return "Beraberlik";
    const s = part.match(/^Skor (\d+)-(\d+)$/);
    if (s) return `Skor ${s[1]}–${s[2]}`;
    return part;
  }).join(" + ");
}

/** Success summary that never counts pending/void picks. */
export function summarizePicks(rows) {
  const won = rows.filter((r) => r.status === "won").length;
  const lost = rows.filter((r) => r.status === "lost").length;
  const pending = rows.filter((r) => r.status === "pending").length;
  const voided = rows.filter((r) => r.status === "void").length;
  const settled = won + lost;
  return { won, lost, settled, pending, voided, total: rows.length, rate: settled ? won / settled : null, enough: settled >= MIN_RATED_PICKS };
}
