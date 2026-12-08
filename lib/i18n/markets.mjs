// Display-only translation of prediction labels, match statuses and server messages.
// The model and evaluation code keep producing the original Turkish labels; nothing here feeds back into them.
import { normalizeLocale } from "./config.mjs";

const TOTAL = /^(\d\.5) (Üst|Alt)$/;
const TEAM_TOTAL = /^(.+) (0\.5|1\.5) (Üst|Alt)$/;
const HANDICAP = /^HMS ([1X2]) \(([+-]1)\)$/;
const HTFT = /^İY.MS ([1X2]).([1X2])$/;
const SCORE = /^Skor (\d+)[-–](\d+)$/;
const WINS = /^(.+) kazanır$/;
const GOAL_LINE = /^Toplam gol (\d\.5)$/;
const SIDE_GOALS = /^(Ev sahibi|Deplasman) (0\.5|1\.5) gol$/;

const FIXED = {
  Beraberlik: "Draw",
  "KG Var": "BTTS: Yes",
  "KG Yok": "BTTS: No",
  "Karşılıklı gol: Evet": "Both teams to score: Yes",
  "Karşılıklı gol: Hayır": "Both teams to score: No",
  "Karşılıklı gol": "Both teams to score",
  "Maç sonucu": "Match result",
  "Alt / Üst": "Over / Under",
  Birleşik: "Combined",
  Diğer: "Other",
  Handikap: "Handicap",
  "Takım golü": "Team goals",
};

function part(text, locale, match) {
  const p = String(text || "").trim();
  if (p === "MS1") return locale === "en" ? `${match?.home ?? "Home"} to win` : `${match?.home ?? "Ev sahibi"} kazanır`;
  if (p === "MS2") return locale === "en" ? `${match?.away ?? "Away"} to win` : `${match?.away ?? "Deplasman"} kazanır`;
  if (locale !== "en") return p;
  if (FIXED[p]) return FIXED[p];
  let m;
  if ((m = p.match(TOTAL))) return `${m[2] === "Üst" ? "Over" : "Under"} ${m[1]}`;
  if ((m = p.match(HANDICAP))) return `Handicap ${m[1]} (${m[2]})`;
  if ((m = p.match(HTFT))) return `HT/FT ${m[1]}/${m[2]}`;
  if ((m = p.match(SCORE))) return `Score ${m[1]}–${m[2]}`;
  if ((m = p.match(GOAL_LINE))) return `Total goals ${m[1]}`;
  if ((m = p.match(SIDE_GOALS))) return `${m[1] === "Ev sahibi" ? "Home" : "Away"} ${m[2]} goals`;
  if ((m = p.match(WINS))) return `${m[1]} to win`;
  if ((m = p.match(TEAM_TOTAL))) return `${m[1]} ${m[3] === "Üst" ? "over" : "under"} ${m[2]}`;
  return p;
}

/** Turns a market code such as "MS1 + 2.5 Üst" into readable text in the chosen language. */
export function localizeMarket(market, locale = "tr", match) {
  const code = normalizeLocale(locale);
  return String(market || "").split(" + ").map((x) => part(x, code, match)).join(" + ");
}

const STATUS_EN = {
  Tamamlandı: "Finished",
  "Maç sonu": "Full time",
  Başlamadı: "Not started",
  Planlandı: "Scheduled",
  Ertelendi: "Postponed",
  "İptal edildi": "Cancelled",
  Canlı: "Live",
  "Devre arası": "Half time",
  "Yeni katılan": "New entrant",
  // Countries in the Elo data file
  İngiltere: "England",
  Almanya: "Germany",
  İspanya: "Spain",
  Fransa: "France",
  İtalya: "Italy",
  Türkiye: "Türkiye",
  "UEFA / diğer ülke": "UEFA / other country",
};
/** Match statuses and country labels coming from data files (display only). */
export function localizeStatus(status, locale = "tr") {
  return normalizeLocale(locale) === "en" ? STATUS_EN[status] || status : status;
}
