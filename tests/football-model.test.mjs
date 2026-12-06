import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("../lib/data.json", import.meta.url), "utf8"));
const moduleSource = readFileSync(new URL("../lib/football.js", import.meta.url), "utf8")
  .replace('import data from "./data.json";', `const data = ${JSON.stringify(data)};`);
if (!moduleSource.includes("export { data };")) throw new Error("Football model test loader could not prepare the application module.");
const model = await import(`data:text/javascript;base64,${Buffer.from(moduleSource).toString("base64")}`);

test("SportScore team variants resolve to their existing Elo baseline names", () => {
  const examples = [
    ["AS Roma", "Roma"],
    ["AFC Ajax", "Ajax"],
    ["Bournemouth AFC", "Bournemouth"],
    ["FC Köln", "Cologne"],
    ["FC Twente Enschede", "Twente"],
    ["FC Kairat Almaty", "Kairat Almaty"],
    ["Malaga", "Málaga CF"],
    ["GNK Dinamo", "GNK Dinamo"],
    ["Omonia Nicosia FC", "Omonia"],
    ["Schalke 04", "Schalke"],
  ];
  examples.push(["Corum Belediyespor", "Çorum"], ["Çorum FK", "Çorum"], ["Corum Futbol Kulubu", "Çorum"]);
  const baselineKeys = new Set(data.ratings.map((team) => model.teamKey(team.team)));
  for (const [feedName, baselineName] of examples) {
    assert.equal(model.teamKey(feedName), model.teamKey(baselineName), `${feedName} should match ${baselineName}`);
    assert.ok(baselineKeys.has(model.teamKey(feedName)), `${feedName} should have a baseline Elo`);
  }
});

test("Corum Belediyespor shares Corum's Elo baseline and increments it chronologically", () => {
  const results = [{
    matchId: "new-team-test",
    date: "2026-10-29",
    time: "20:00",
    home: "Corum Belediyespor",
    away: "Arsenal",
    homeGoals: 0,
    awayGoals: 4,
    competition: "Süper Lig",
  }];
  const before = model.ratingsBefore("2026-10-29", results);
  const after = model.ratingsBefore("2026-10-30", results);
  assert.equal(model.ratingFor("Corum Belediyespor", before).elo, 1388);
  assert.equal(model.ratingFor("Çorum", before).elo, 1388);
  assert.notEqual(model.ratingFor("Corum Belediyespor", after).elo, 1388);
  assert.equal(model.ratingFor("Corum Belediyespor", after).elo, model.ratingFor("Çorum", after).elo);
  const displayed=model.getAllMatches([],results).find(match=>match.id==="new-team-test");
  assert.equal(displayed.home,"Çorum");
});

test("completed results without saved predictions receive clearly marked backtest records", () => {
  const results = [{
    matchId: "backtest-match",
    date: "2026-10-30",
    time: "20:00",
    home: "Corum Belediyespor",
    away: "Arsenal",
    homeGoals: 0,
    awayGoals: 4,
    competition: "Süper Lig",
  }];
  const output = model.backfillCompletedForecasts([], results, []);
  assert.equal(output.added, 1);
  assert.equal(output.forecasts[0].predictionType, "backtest");
  assert.equal(output.forecasts[0].matchId, "backtest-match");
  assert.ok(output.forecasts[0].forecast.main.market);
  assert.ok(output.forecasts[0].forecast.risk.market);
  assert.doesNotMatch(output.forecasts[0].forecast.risk.market, /^Skor\s|^İY\/MS\s/);
});

test("goal lines and team goal under picks are scored from full time results", () => {
  const match = { home: "Arsenal", away: "Chelsea" };
  const result = { homeGoals: 2, awayGoals: 0 };
  assert.equal(model.evaluateMarket("1.5 Üst", match, result), true);
  assert.equal(model.evaluateMarket("3.5 Alt", match, result), true);
  assert.equal(model.evaluateMarket("Arsenal 1.5 Üst", match, result), true);
  assert.equal(model.evaluateMarket("Chelsea 0.5 Alt", match, result), true);
  assert.equal(model.evaluateMarket("Arsenal 1.5 Üst + 3.5 Alt", match, result), true);
});

test("active risk alternative never uses half-time/full-time or exact-score markets", () => {
  const emptyStats = { played: 0, gf: 0, ga: 0 };
  for (const difference of [-500, -250, 0, 250, 500]) {
    const forecast = model.forecastMatch(
      { home: "Arsenal", away: "Chelsea" },
      { elo: 1500 + difference },
      { elo: 1500 },
      emptyStats,
      emptyStats,
      emptyStats,
      emptyStats,
    );
    assert.ok(forecast.risk?.market);
    assert.equal(forecast.risk.supportsMain, true);
    assert.ok(forecast.risk.p < forecast.main.p);
    assert.doesNotMatch(forecast.risk.market, /^Skor\s|^İY\/MS\s/);
  }
});

test("backtest forecast does not use other scores from the same match date", () => {
  const target = {
    matchId: "same-day-target",
    date: "2026-10-30",
    time: "20:00",
    home: "Corum Belediyespor",
    away: "Arsenal",
    homeGoals: 0,
    awayGoals: 4,
    competition: "Süper Lig",
  };
  const sameDayResult = {
    matchId: "same-day-earlier",
    date: "2026-10-30",
    time: "15:00",
    home: "Arsenal",
    away: "Roma",
    homeGoals: 5,
    awayGoals: 0,
    competition: "Premier League",
  };
  const withoutSameDay = model.backfillCompletedForecasts([], [target], []).forecasts[0].forecast;
  const withSameDay = model.backfillCompletedForecasts([], [target, sameDayResult], []).forecasts.find((row) => row.matchId === target.matchId).forecast;
  assert.equal(withSameDay.main.market, withoutSameDay.main.market);
  assert.equal(withSameDay.main.p, withoutSameDay.main.p);
});
