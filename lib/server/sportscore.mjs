export const SPORT_SCORE_PROVIDER = "SportScore";
export const SPORT_SCORE_BASE_URL = "https://sportscore.com/api/v1/fixtures/";

export const COMPETITIONS = [
  { id: 39, name: "Premier League", slug: "english-premier-league" },
  { id: 140, name: "La Liga", slug: "spanish-la-liga" },
  { id: 135, name: "Serie A", slug: "italian-serie-a" },
  { id: 61, name: "Ligue 1", slug: "french-ligue-1" },
  { id: 78, name: "Bundesliga", slug: "bundesliga" },
  { id: 203, name: "Süper Lig", slug: "turkish-super-league" },
  { id: 2, name: "UEFA Champions League", slug: "uefa-champions-league" },
  { id: 3, name: "UEFA Europa League", slug: "uefa-europa-league" },
  { id: 848, name: "UEFA Conference League", slug: "uefa-europa-conference-league" },
];

const STATUS_CODES = {
  finished: "FT",
  completed: "FT",
  upcoming: "NS",
  scheduled: "NS",
  live: "LIVE",
  in_progress: "LIVE",
  postponed: "PST",
  cancelled: "CANC",
  canceled: "CANC",
  abandoned: "ABD",
  suspended: "SUSP",
};

function parseScore(value) {
  if (value === null || value === undefined || value === "") return null;
  const score = Number(value);
  return Number.isInteger(score) && score >= 0 ? score : null;
}

function istanbulKickoff(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("SportScore maç saati geçersiz.");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const valueByType = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${valueByType.year}-${valueByType.month}-${valueByType.day}T${valueByType.hour}:${valueByType.minute}:${valueByType.second}+03:00`;
}

export function normalizeSportScoreMatch(item, competition, now = new Date()) {
  const matchUrl = String(item?.url || "");
  const externalId = matchUrl.split("/").filter(Boolean).at(-1);
  const home = String(item?.home || "").trim();
  const away = String(item?.away || "").trim();
  const kickoff = istanbulKickoff(item?.time);
  const status = String(item?.status || "").trim().toLowerCase();
  const statusCode = STATUS_CODES[status];

  if (!externalId || !/^[a-z0-9-]+$/i.test(externalId)) throw new Error("SportScore maç kimliği eksik veya geçersiz.");
  if (!home || !away || home === away) throw new Error(`Maç ${externalId} için takım adları geçersiz.`);
  if (!statusCode) throw new Error(`Maç ${externalId} için bilinmeyen durum: ${status || "yok"}.`);

  const homeGoals = parseScore(item.home_score);
  const awayGoals = parseScore(item.away_score);
  const finished = statusCode === "FT" && homeGoals !== null && awayGoals !== null;
  const kickoffDate = kickoff.slice(0, 10);
  const [, year, month] = kickoffDate.match(/^(\d{4})-(\d{2})-/) || [];
  const season = Number(year) - (Number(month) < 7 ? 1 : 0);
  const statusLabels = {
    FT: "Tamamlandı", NS: "Planlandı", LIVE: "Canlı", PST: "Ertelendi",
    CANC: "İptal edildi", ABD: "Yarıda kaldı", SUSP: "Askıya alındı",
  };

  return {
    provider: SPORT_SCORE_PROVIDER,
    externalId,
    matchId: `sportscore-${externalId}`,
    competitionId: competition.id,
    competition: competition.name,
    season,
    kickoff,
    round: "",
    statusCode,
    status: statusLabels[statusCode],
    homeTeamId: null,
    home,
    awayTeamId: null,
    away,
    homeGoals: finished ? homeGoals : null,
    awayGoals: finished ? awayGoals : null,
    source: SPORT_SCORE_PROVIDER,
    updatedAt: now.toISOString(),
  };
}

function retryDelay(response, attempt) {
  const header = response.headers?.get?.("retry-after");
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.max(1_000, Math.min(seconds * 1_000, 60_000));
    const retryAt = Date.parse(header);
    if (!Number.isNaN(retryAt)) return Math.max(1_000, Math.min(retryAt - Date.now(), 60_000));
  }
  return Math.min(5_000 * (2 ** attempt), 60_000);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchCompetitionDate({ competition, date, fetchImpl = fetch, sleepImpl = wait }) {
  const url = new URL(SPORT_SCORE_BASE_URL);
  url.searchParams.set("sport", "football");
  url.searchParams.set("date", date);
  url.searchParams.set("competition", competition.slug);
  url.searchParams.set("limit", "200");

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetchImpl(url, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 429 && attempt < 3) {
      await sleepImpl(retryDelay(response, attempt));
      continue;
    }
    if (response.status === 429) {
      throw new Error(`${competition.name} ${date}: SportScore HTTP 429; ücretsiz istek sınırı dolu. Birkaç dakika bekleyip yeniden deneyin.`);
    }
    if (!response.ok) throw new Error(`${competition.name} ${date}: SportScore API HTTP ${response.status}.`);

    const payload = await response.json();
    if (payload?.error) throw new Error(`${competition.name} ${date}: ${String(payload.error).slice(0, 300)}`);
    if (!Array.isArray(payload?.matches)) throw new Error(`${competition.name} ${date}: API yanıt biçimi beklenenden farklı.`);
    return payload.matches.map((item) => normalizeSportScoreMatch(item, competition));
  }
  throw new Error(`${competition.name} ${date}: SportScore yanıt vermedi.`);
}

export function isFinalStatus(statusCode) {
  return ["FT", "AET", "PEN"].includes(String(statusCode || "").toUpperCase());
}
