// Read-only helpers for the admin panel: sync history overview and data-quality checks.
// Nothing here writes to football_matches or changes Elo inputs.
import { existsSync } from "node:fs";
import { DEFAULT_DATABASE_PATH, openFootballDatabase } from "./football-db.mjs";

const FINAL = new Set(["FT", "AET", "PEN"]);
const INTERRUPTED = new Set(["PST", "CANC", "ABD", "SUSP"]);

/** Opens the local football database only when it already exists (never creates one from the admin panel). */
export function openExistingFootballDatabase(databasePath = DEFAULT_DATABASE_PATH) {
  if (!existsSync(databasePath)) return null;
  try { return openFootballDatabase(databasePath); } catch { return null; }
}

export function readSyncOverview(db) {
  const runs = db.prepare(`
    SELECT id, started_at, completed_at, season_list, fixture_count, result_count, error
    FROM football_sync_runs ORDER BY id DESC LIMIT 20
  `).all();
  const totals = db.prepare(`
    SELECT COUNT(*) AS total,
      SUM(CASE WHEN status_code IN ('FT','AET','PEN') AND home_goals IS NOT NULL AND away_goals IS NOT NULL THEN 1 ELSE 0 END) AS finished,
      SUM(CASE WHEN status_code = 'NS' THEN 1 ELSE 0 END) AS scheduled,
      MAX(updated_at) AS last_updated,
      MIN(substr(kickoff, 1, 10)) AS first_date,
      MAX(substr(kickoff, 1, 10)) AS last_date
    FROM football_matches
  `).get();
  const competitions = db.prepare(`
    SELECT competition, COUNT(*) AS total,
      SUM(CASE WHEN status_code IN ('FT','AET','PEN') THEN 1 ELSE 0 END) AS finished,
      MAX(updated_at) AS last_updated
    FROM football_matches GROUP BY competition ORDER BY competition
  `).all();
  return {
    runs: runs.map((run) => ({ ...run, ok: !run.error })),
    lastRun: runs[0] || null,
    lastSuccessfulRun: runs.find((run) => !run.error) || null,
    totals: { total: totals.total || 0, finished: totals.finished || 0, scheduled: totals.scheduled || 0, lastUpdated: totals.last_updated || null, firstDate: totals.first_date || null, lastDate: totals.last_date || null },
    competitions,
  };
}

export function readMatchRows(db, fromDate) {
  return db.prepare(`
    SELECT match_id, competition, kickoff, status_code, status, home, away, home_goals, away_goals, updated_at
    FROM football_matches WHERE substr(kickoff, 1, 10) >= ? ORDER BY kickoff
  `).all(fromDate);
}

/**
 * Flags rows an operator should look at. `keyOf` is the app's team-name normaliser and `knownKeys`
 * the normalised names in the Elo baseline, so the same matching rules as the rest of the app apply.
 */
export function analyzeDataQuality(rows, { keyOf, knownKeys, canonicalName = (name) => name, now = Date.now(), lateHours = 3 }) {
  const issues = [];
  const unknown = new Map();
  const byFixture = new Map();
  const counts = { late: 0, missingScore: 0, interrupted: 0, unknownTeam: 0, duplicate: 0 };
  for (const row of rows) {
    const base = { matchId: row.match_id, competition: row.competition, kickoff: row.kickoff, home: row.home, away: row.away, status: row.status };
    const kickoffMs = Date.parse(row.kickoff);
    const hasGoals = Number.isInteger(row.home_goals) && Number.isInteger(row.away_goals);
    if (FINAL.has(row.status_code) && !hasGoals) {
      counts.missingScore += 1;
      issues.push({ ...base, type: "missing_score", severity: "high", title: "Skor eksik", detail: "Maç tamamlandı görünüyor ancak skor kaydı yok." });
    } else if (!FINAL.has(row.status_code) && !INTERRUPTED.has(row.status_code) && Number.isFinite(kickoffMs) && now - kickoffMs > lateHours * 3600 * 1000) {
      counts.late += 1;
      issues.push({ ...base, type: "late_result", severity: "medium", title: "Sonuç gecikiyor", detail: `Başlama saatinden ${lateHours} saatten fazla geçti; durum: ${row.status}.` });
    }
    if (INTERRUPTED.has(row.status_code)) {
      counts.interrupted += 1;
      issues.push({ ...base, type: "interrupted", severity: "low", title: row.status, detail: "Ertelenen, iptal edilen veya yarıda kalan maç; resmî kaynaktan kontrol edin." });
    }
    for (const name of [row.home, row.away]) {
      const key = keyOf(name);
      if (!knownKeys.has(key)) {
        const entry = unknown.get(key) || { name, canonical: canonicalName(name), count: 0, example: base };
        entry.count += 1;
        unknown.set(key, entry);
      }
    }
    const fixtureKey = `${String(row.kickoff).slice(0, 10)}|${keyOf(row.home)}|${keyOf(row.away)}`;
    const list = byFixture.get(fixtureKey) || [];
    list.push(base);
    byFixture.set(fixtureKey, list);
  }
  for (const list of byFixture.values()) {
    if (list.length < 2) continue;
    counts.duplicate += list.length;
    for (const item of list) issues.push({ ...item, type: "duplicate", severity: "high", title: "Olası çift kayıt", detail: `Aynı gün aynı eşleşme için ${list.length} kayıt var.` });
  }
  const unknownTeams = [...unknown.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "tr"));
  counts.unknownTeam = unknownTeams.length;
  const order = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity] || String(b.kickoff).localeCompare(String(a.kickoff)));
  return { checked: rows.length, counts, issues: issues.slice(0, 300), truncated: issues.length > 300, unknownTeams };
}

export function toCsv(rows, columns) {
  const cell = (value) => {
    let text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `﻿${[columns.map(([, label]) => cell(label)).join(","), ...rows.map((row) => columns.map(([key]) => cell(row[key])).join(","))].join("\n")}`;
}
