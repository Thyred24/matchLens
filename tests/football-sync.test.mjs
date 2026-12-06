import test from "node:test";
import assert from "node:assert/strict";
import { COMPETITIONS, fetchCompetitionDate, isFinalStatus, normalizeSportScoreMatch } from "../lib/server/sportscore.mjs";
import { openFootballDatabase, readFootballFeed, upsertFootballMatches } from "../lib/server/football-db.mjs";

const premierLeague = COMPETITIONS.find((competition) => competition.slug === "english-premier-league");

function apiFixture({ id = "4jwq2ghnypjpm0v", status = "finished", homeGoals = "2", awayGoals = "1", date = "2026-10-30T17:00:00+00:00" } = {}) {
  return {
    url: `/football/match/arsenal-vs-manchester-united/${id}/`,
    time: date,
    status,
    home: "Arsenal",
    away: "Manchester United",
    home_score: homeGoals,
    away_score: awayGoals,
  };
}

test("completed SportScore matches map into stable app rows and Istanbul time", () => {
  const row = normalizeSportScoreMatch(apiFixture(), premierLeague, new Date("2026-10-30T20:10:00Z"));
  assert.equal(row.matchId, "sportscore-4jwq2ghnypjpm0v");
  assert.equal(row.statusCode, "FT");
  assert.equal(row.homeGoals, 2);
  assert.equal(row.awayGoals, 1);
  assert.equal(row.kickoff, "2026-10-30T20:00:00+03:00");
  assert.equal(row.season, 2026);
});

test("upcoming matches do not expose a final score", () => {
  const row = normalizeSportScoreMatch(apiFixture({ status: "upcoming", homeGoals: null, awayGoals: null }), premierLeague);
  assert.equal(row.statusCode, "NS");
  assert.equal(row.homeGoals, null);
  assert.equal(row.awayGoals, null);
  assert.equal(isFinalStatus(row.statusCode), false);
});

test("regular, extra-time and penalty finishes count as completed", () => {
  for (const status of ["FT", "AET", "PEN"]) assert.equal(isFinalStatus(status), true);
  for (const status of ["NS", "PST", "CANC", "ABD", "SUSP", "LIVE"]) assert.equal(isFinalStatus(status), false);
});

test("malformed SportScore rows are rejected before import", () => {
  assert.throws(() => normalizeSportScoreMatch({ ...apiFixture(), url: "" }, premierLeague), /maç kimliği/);
  assert.throws(() => normalizeSportScoreMatch({ ...apiFixture(), status: "mystery" }, premierLeague), /bilinmeyen durum/);
});

test("SportScore daily request uses the selected competition and needs no API key", async () => {
  let requestedUrl;
  let requestedHeaders;
  const rows = await fetchCompetitionDate({
    competition: premierLeague,
    date: "2026-10-30",
    fetchImpl: async (url, options) => {
      requestedUrl = new URL(url);
      requestedHeaders = options.headers;
      return { ok: true, status: 200, json: async () => ({ matches: [apiFixture()] }) };
    },
  });
  assert.equal(requestedUrl.searchParams.get("date"), "2026-10-30");
  assert.equal(requestedUrl.searchParams.get("competition"), "english-premier-league");
  assert.equal(requestedHeaders["x-api-key"], undefined);
  assert.equal(rows.length, 1);
});

test("SportScore 429 responses wait and retry", async () => {
  let calls = 0;
  const waits = [];
  const rows = await fetchCompetitionDate({
    competition: premierLeague,
    date: "2026-10-30",
    sleepImpl: async (ms) => waits.push(ms),
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return { ok: false, status: 429, headers: { get: () => "2" } };
      return { ok: true, status: 200, json: async () => ({ matches: [apiFixture()] }) };
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(waits, [2_000]);
  assert.equal(rows.length, 1);
});

test("SQLite upsert is idempotent and accepts corrected final scores", () => {
  const db = openFootballDatabase(":memory:");
  try {
    const first = normalizeSportScoreMatch(apiFixture(), premierLeague, new Date("2026-10-30T20:10:00Z"));
    const corrected = normalizeSportScoreMatch(apiFixture({ homeGoals: "3" }), premierLeague, new Date("2026-10-30T20:15:00Z"));
    upsertFootballMatches(db, [first]);
    upsertFootballMatches(db, [corrected]);
    const rows = db.prepare("SELECT COUNT(*) AS n, MAX(home_goals) AS goals FROM football_matches").get();
    assert.equal(rows.n, 1);
    assert.equal(rows.goals, 3);
  } finally {
    db.close();
  }
});

test("SQLite feed omits the static Elo baseline and emits only final results", () => {
  const db = openFootballDatabase(":memory:");
  try {
    const old = normalizeSportScoreMatch(apiFixture({ id: "old-match", date: "2026-10-25T17:00:00+00:00" }), premierLeague);
    const current = normalizeSportScoreMatch(apiFixture({ id: "current-match", date: "2026-10-30T17:00:00+00:00" }), premierLeague);
    const upcoming = normalizeSportScoreMatch(apiFixture({ id: "upcoming-match", status: "upcoming", homeGoals: null, awayGoals: null, date: "2026-11-02T17:00:00+00:00" }), premierLeague);
    upsertFootballMatches(db, [old, current, upcoming]);
    const feed = readFootballFeed(db, "2026-10-27");
    assert.deepEqual(feed.results.map((row) => row.matchId), ["sportscore-current-match"]);
    assert.deepEqual(feed.fixtures.map((row) => row.id), ["sportscore-upcoming-match"]);
    assert.equal(feed.results[0].homeGoals, 2);
  } finally {
    db.close();
  }
});
