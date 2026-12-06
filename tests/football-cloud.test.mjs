import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Serverless path: SportScore → Supabase mirror (football_matches) → the same fixtures/results feed.
// Supabase and SportScore are both simulated in-process; no network is used.
const table = new Map();
const runs = [];
const realFetch = globalThis.fetch;

function fakeFetch(input, options = {}) {
  const url = new URL(String(input));
  if (url.hostname === "sportscore.com") {
    const date = url.searchParams.get("date"), slug = url.searchParams.get("competition");
    const matches = slug === "turkish-super-league" ? [
      { url: `/football/match/a-vs-b/fin${date.replace(/-/g, "")}/`, time: `${date}T16:00:00+00:00`, status: "finished", home: "Galatasaray", away: "Fenerbahce", home_score: "2", away_score: "1" },
      { url: `/football/match/c-vs-d/up${date.replace(/-/g, "")}/`, time: `${date}T18:00:00+00:00`, status: "upcoming", home: "Besiktas", away: "Trabzonspor", home_score: null, away_score: null },
    ] : [];
    return Promise.resolve(new Response(JSON.stringify({ matches }), { status: 200, headers: { "content-type": "application/json" } }));
  }
  if (url.hostname === "db.test") {
    const path = url.pathname.replace("/rest/v1/", "");
    if (path === "football_matches" && options.method === "POST") {
      for (const row of JSON.parse(options.body)) table.set(`${row.provider}|${row.external_id}`, { ...table.get(`${row.provider}|${row.external_id}`), ...row });
      return Promise.resolve(new Response(null, { status: 201 }));
    }
    if (path === "football_matches") {
      const from = (url.searchParams.get("kickoff") || "gte.").slice(4);
      const rows = [...table.values()].filter((r) => r.kickoff >= from).sort((a, b) => a.kickoff.localeCompare(b.kickoff));
      const [start, end] = String(options.headers?.Range || "0-999").split("-").map(Number);
      return Promise.resolve(new Response(JSON.stringify(rows.slice(start, end + 1)), { status: 200 }));
    }
    if (path === "football_sync_runs" && options.method === "POST") { runs.unshift(JSON.parse(options.body)); return Promise.resolve(new Response(null, { status: 201 })); }
    if (path === "football_sync_runs") return Promise.resolve(new Response(JSON.stringify(runs), { status: 200 }));
  }
  return Promise.reject(new Error(`unexpected fetch ${url}`));
}

test("serverless sync writes SportScore rows to Supabase and the feed reads them back", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "matchlens-cloud-"));
  const cwd = process.cwd();
  process.chdir(dir); // no data/football.sqlite here → the loader must use the Supabase mirror
  process.env.SUPABASE_URL = "https://db.test";
  process.env.SUPABASE_SECRET_KEY = "test-key";
  globalThis.fetch = fakeFetch;
  t.after(() => { globalThis.fetch = realFetch; process.chdir(cwd); rmSync(dir, { recursive: true, force: true }); delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SECRET_KEY; });

  const { syncFootballWindow } = await import(`../lib/server/football-sync.mjs?${Date.now()}`);
  const { loadFootballFeed } = await import("../lib/server/football-source.mjs");
  const { cloudSyncOverview } = await import("../lib/server/football-cloud.mjs");

  const result = await syncFootballWindow({ from: "2026-12-01", to: "2026-12-02", budgetMs: 60_000 });
  assert.equal(result.days, 2);
  assert.equal(result.requests, 18, "9 competitions × 2 days");
  assert.equal(result.matches, 4);
  assert.equal(result.results, 2);
  assert.equal(result.local, false);
  assert.equal(table.size, 4);

  // Re-running does not duplicate rows (upsert on provider + external id).
  await syncFootballWindow({ from: "2026-12-01", to: "2026-12-02", budgetMs: 60_000 });
  assert.equal(table.size, 4);

  const feed = await loadFootballFeed("2026-10-27", { fresh: true });
  assert.equal(feed.source, "supabase");
  assert.equal(feed.results.length, 2);
  assert.equal(feed.fixtures.length, 2);
  assert.deepEqual(Object.keys(feed.results[0]).sort(), ["away", "awayGoals", "competition", "date", "home", "homeGoals", "matchId", "source", "time"].sort());
  assert.equal(feed.results[0].homeGoals, 2);
  assert.equal(feed.results[0].time, "19:00", "kickoff stays in Istanbul time");

  const overview = await cloudSyncOverview();
  assert.equal(overview.totals.total, 4);
  assert.equal(overview.totals.finished, 2);
  assert.equal(overview.lastRun.fixture_count, 4);
});
