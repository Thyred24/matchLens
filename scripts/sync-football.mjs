import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { COMPETITIONS, fetchCompetitionDate } from "../lib/server/sportscore.mjs";
import { logFootballSync, openFootballDatabase, upsertFootballMatches } from "../lib/server/football-db.mjs";

function parseDateArg(name, fallback) {
  const value = process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) || fallback;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error(`Tarih geçersiz: --${name}=YYYY-MM-DD biçimini kullanın.`);
  }
  return value;
}

function shiftDate(date, days) {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function datesBetween(from, to) {
  if (from > to) throw new Error("Başlangıç tarihi bitiş tarihinden sonra olamaz.");
  const dates = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) dates.push(date);
  return dates;
}

function localDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
}

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

const projectData = JSON.parse(readFileSync(resolve(process.cwd(), "lib/data.json"), "utf8"));
const db = openFootballDatabase();
const startedAt = new Date().toISOString();
const allRows = [];
let resultCount = 0;

try {
  const storedMatches = db.prepare("SELECT COUNT(*) AS count FROM football_matches").get().count;
  const fullSync = process.argv.includes("--full") || storedMatches === 0;
  const defaultFrom = fullSync ? shiftDate(projectData.asOf, -1) : shiftDate(localDate(), -7);
  const defaultTo = fullSync ? shiftDate(localDate(), 30) : shiftDate(localDate(), 3);
  const from = parseDateArg("from", defaultFrom);
  const to = parseDateArg("to", defaultTo);
  const dates = datesBetween(from, to);
  console.log(`${fullSync ? "Tam tarama" : "Hızlı güncelleme"}: ${from} – ${to} (${dates.length} gün, ${dates.length * COMPETITIONS.length} istek).`);

  for (const date of dates) {
    for (const competition of COMPETITIONS) {
      const rows = await fetchCompetitionDate({ competition, date });
      allRows.push(...rows);
      resultCount += rows.filter((row) => row.homeGoals !== null && row.awayGoals !== null).length;
      await delay(400);
    }
    const daysScanned = dates.indexOf(date) + 1;
    if (daysScanned % 3 === 0 || date === dates.at(-1)) {
      console.log(`${date}: ${allRows.length} maç bulundu; ${daysScanned}/${dates.length} gün tarandı.`);
    }
  }

  const missingCompetitions = COMPETITIONS.filter((competition) => !allRows.some((row) => row.competitionId === competition.id));
  if (fullSync && missingCompetitions.length) {
    throw new Error(`Bu tarih aralığında maç bulunamadı: ${missingCompetitions.map(({ name }) => name).join(", " )}. Aralığı genişletip tekrar deneyin.`);
  }

  upsertFootballMatches(db, allRows);
  logFootballSync(db, {
    startedAt,
    completedAt: new Date().toISOString(),
    seasons: [...new Set(allRows.map((row) => row.season))].sort((a, b) => a - b),
    fixtureCount: allRows.length,
    resultCount,
  });
  const total = db.prepare("SELECT COUNT(*) AS count FROM football_matches").get().count;
  console.log(`Eşitleme tamamlandı: ${allRows.length} SportScore maçı güncellendi (${resultCount} sonuçlu). SQLite toplamı: ${total}.`);
} catch (error) {
  logFootballSync(db, {
    startedAt,
    completedAt: new Date().toISOString(),
    seasons: [...new Set(allRows.map((row) => row.season))].sort((a, b) => a - b),
    fixtureCount: allRows.length,
    resultCount,
    error: String(error?.message || error).slice(0, 500),
  });
  console.error(`Eşitleme tamamlanamadı: ${error?.message || error}`);
  process.exitCode = 1;
} finally {
  db.close();
}
