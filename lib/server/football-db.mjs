import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DEFAULT_DATABASE_PATH = join(process.cwd(), "data", "football.sqlite");

export function openFootballDatabase(databasePath = DEFAULT_DATABASE_PATH) {
  mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS football_matches (
      provider TEXT NOT NULL,
      external_id TEXT NOT NULL,
      match_id TEXT NOT NULL UNIQUE,
      competition_id INTEGER NOT NULL,
      competition TEXT NOT NULL,
      season INTEGER NOT NULL,
      kickoff TEXT NOT NULL,
      round TEXT,
      status_code TEXT NOT NULL,
      status TEXT NOT NULL,
      home_team_id INTEGER,
      home TEXT NOT NULL,
      away_team_id INTEGER,
      away TEXT NOT NULL,
      home_goals INTEGER,
      away_goals INTEGER,
      source TEXT NOT NULL,
      verified_source_url TEXT,
      verified_at TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (provider, external_id)
    ) STRICT;

    CREATE INDEX IF NOT EXISTS football_matches_kickoff_idx
      ON football_matches (kickoff);
    CREATE INDEX IF NOT EXISTS football_matches_competition_idx
      ON football_matches (competition_id, season, kickoff);
    CREATE TABLE IF NOT EXISTS football_sync_runs (
      id INTEGER PRIMARY KEY,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      season_list TEXT NOT NULL,
      fixture_count INTEGER NOT NULL DEFAULT 0,
      result_count INTEGER NOT NULL DEFAULT 0,
      error TEXT
    ) STRICT;
  `);
  return db;
}

export function upsertFootballMatches(db, records) {
  const statement = db.prepare(`
    INSERT INTO football_matches (
      provider, external_id, match_id, competition_id, competition, season,
      kickoff, round, status_code, status, home_team_id, home, away_team_id,
      away, home_goals, away_goals, source, updated_at
    ) VALUES (
      $provider, $externalId, $matchId, $competitionId, $competition, $season,
      $kickoff, $round, $statusCode, $status, $homeTeamId, $home, $awayTeamId,
      $away, $homeGoals, $awayGoals, $source, $updatedAt
    )
    ON CONFLICT(provider, external_id) DO UPDATE SET
      match_id = excluded.match_id,
      competition_id = excluded.competition_id,
      competition = excluded.competition,
      season = excluded.season,
      kickoff = excluded.kickoff,
      round = excluded.round,
      status_code = excluded.status_code,
      status = excluded.status,
      home_team_id = excluded.home_team_id,
      home = excluded.home,
      away_team_id = excluded.away_team_id,
      away = excluded.away,
      home_goals = excluded.home_goals,
      away_goals = excluded.away_goals,
      source = excluded.source,
      updated_at = excluded.updated_at
  `);
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const row of records) statement.run(row);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function readFootballFeed(db, fromDate = "2026-10-27") {
  const rows = db.prepare(`
    SELECT match_id, competition, kickoff, round, status_code, status,
      home, away, home_goals, away_goals, source
    FROM football_matches
    WHERE substr(kickoff, 1, 10) >= ?
    ORDER BY kickoff, match_id
  `).all(fromDate);
  return feedFromRows(rows);
}

/** Converts stored match rows (SQLite or the Supabase mirror, same columns) into the app's fixtures/results feed. */
export function feedFromRows(rows) {
  const fixtures = [];
  const results = [];
  for (const row of rows) {
    const date = row.kickoff.slice(0, 10);
    const time = row.kickoff.slice(11, 16);
    const homeGoals = row.home_goals == null ? null : Number(row.home_goals);
    const awayGoals = row.away_goals == null ? null : Number(row.away_goals);
    const scored = ["FT", "AET", "PEN"].includes(row.status_code)
      && Number.isInteger(homeGoals)
      && Number.isInteger(awayGoals);
    const common = {
      id: row.match_id,
      date,
      time,
      competition: row.competition,
      stage: row.round || "",
      home: row.home,
      away: row.away,
      status: scored ? "Tamamlandı" : row.status,
      source: row.source,
    };

    if (scored) {
      results.push({
        matchId: row.match_id,
        date,
        time,
        competition: row.competition,
        home: row.home,
        away: row.away,
        homeGoals,
        awayGoals,
        source: row.source,
      });
    } else {
      fixtures.push({ ...common, homeGoals: null, awayGoals: null });
    }
  }
  return { fixtures, results };
}

export function logFootballSync(db, { startedAt, completedAt, seasons, fixtureCount, resultCount, error = null }) {
  db.prepare(`
    INSERT INTO football_sync_runs (
      started_at, completed_at, season_list, fixture_count, result_count, error
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).run(startedAt, completedAt, seasons.join(","), fixtureCount, resultCount, error);
}
