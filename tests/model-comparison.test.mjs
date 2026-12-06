import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("../lib/data.json", import.meta.url), "utf8"));
const footballSource = readFileSync(new URL("../lib/football.js", import.meta.url), "utf8")
  .replace('import data from "./data.json";', `const data = ${JSON.stringify(data)};`);
const footballUrl = `data:text/javascript;base64,${Buffer.from(footballSource).toString("base64")}`;
const football = await import(footballUrl);
const comparisonSource = readFileSync(new URL("../lib/model-comparison.js", import.meta.url), "utf8")
  .replace('import { data, evaluateMarket, hasScore, teamKey } from "./football.js";', `const { data, evaluateMarket, hasScore, teamKey } = await import("${footballUrl}");`);
const comparison = await import(`data:text/javascript;base64,${Buffer.from(comparisonSource).toString("base64")}`);

const results = [
  { matchId: "test-1", date: "2026-10-28", time: "18:00", competition: "Premier League", home: "Arsenal", away: "Chelsea", homeGoals: 2, awayGoals: 1 },
  { matchId: "test-2", date: "2026-10-29", time: "18:00", competition: "La Liga", home: "Barcelona", away: "Real Madrid", homeGoals: 1, awayGoals: 1 },
  { matchId: "test-3", date: "2026-10-30", time: "18:00", competition: "Serie A", home: "Roma", away: "Milan", homeGoals: 0, awayGoals: 2 },
];
const active = results.map((match) => ({
  matchId: match.matchId,
  date: match.date,
  forecast: {
    homeElo: 1550,
    awayElo: 1500,
    lh: 1.6,
    la: 1.2,
    probs: { MS1: 0.5, Beraberlik: 0.25, MS2: 0.25 },
    main: { market: "2.5 Alt", p: 0.5 },
    risk: { market: "MS1 + 4.5 Alt", p: 0.2 },
  },
}));

test("learned model compares with active model on the same completed matches", () => {
  const report = comparison.compareCompletedModels(active, results);
  assert.equal(report.trainingMatches, data.scoreModel.matches);
  assert.equal(report.evaluationMatches, results.length);
  assert.equal(report.models.active.matches, results.length);
  assert.equal(report.models.learned.matches, results.length);
  assert.equal(report.models.hybrid.matches, results.length);
  assert.equal(report.goalMarkets.length, 9);
  assert.equal(report.models.learned.main.matches, results.length);
  assert.equal(report.models.learned.risk.matches, results.length);
  assert.equal(report.models.hybrid.main.matches, results.length);
  assert.equal(report.models.hybrid.risk.matches, results.length);
  assert.equal(Object.keys(report.score.points).length,3);
  for (const row of report.rows) {
    assert.ok(Math.abs(row.learnedProbs.reduce((sum, probability) => sum + probability, 0) - 1) < 1e-9);
    assert.ok(Math.abs(row.hybridProbs.reduce((sum, probability) => sum + probability, 0) - 1) < 1e-9);
    assert.ok(row.learnedMain?.market);
    assert.ok(["normal", "cautious"].includes(row.learnedMain.confidence));
    assert.notEqual(football.evaluateMarket(row.learnedMain.market, row.result, row.result), null);
    assert.ok(row.learnedRisk?.market);
    assert.doesNotMatch(row.learnedRisk.market, /^Skor\s|^İY\/MS\s/);
    assert.ok(row.hybridMain?.market);
    assert.ok(row.hybridRisk?.supportsMain);
  }
  assert.ok(Number.isFinite(report.models.learned.brier));
  assert.ok(Number.isFinite(report.models.learned.logLoss));
});

test("hybrid system creates a blended market pick and evaluates saved pre-match snapshots",()=>{
  const match={...results[0],matchId:"hybrid-future",date:"2026-10-31",homeGoals:null,awayGoals:null};
  const activeForecast={lh:1.7,la:1.1,homeElo:1580,awayElo:1490,probs:{MS1:.55,Beraberlik:.25,MS2:.2},main:{market:"1.5 Üst",p:.7},risk:{market:"1.5 Üst + 4.5 Alt",p:.3,supportsMain:true}};
  const hybrid=comparison.forecastHybridSystem(match,results,1580,1490,activeForecast);
  assert.ok(hybrid?.main?.market&&hybrid?.risk?.supportsMain);
  const saved={matchId:"test-1",forecast:activeForecast,comparison:{learned:comparison.forecastNewSystem(match,results,1580,1490),hybrid}};
  const report=comparison.compareCompletedModels([saved],results.slice(0,1));
  assert.equal(report.evaluationMatches,1);
  assert.equal(report.rows[0].learnedMain.market,saved.comparison.learned.main.market);
  assert.equal(report.rows[0].hybridMain.market,hybrid.main.market);
});

test("model evaluation filters the same match set and excludes cutoff-date results", () => {
  const report = comparison.compareCompletedModels(active, [
    ...results,
    { ...results[0], matchId: "cutoff", date: data.asOf },
  ], { competition: "La Liga" });
  assert.equal(report.evaluationMatches, 1);
  assert.equal(report.rows[0].competition, "La Liga");
});

test("same-day results do not enter a match's learned features", () => {
  const before = comparison.compareCompletedModels(active, results).rows[0].learnedProbs;
  const withSameDay = comparison.compareCompletedModels(active, [
    ...results,
    { matchId: "same-day", date: results[0].date, time: "09:00", competition: "Premier League", home: "Liverpool", away: "Manchester City", homeGoals: 5, awayGoals: 0 },
  ]).rows[0].learnedProbs;
  assert.deepEqual(withSameDay, before);
});

test("new system returns a market choice and score-free risk alternative", () => {
  const match = { ...results[0], matchId: "upcoming", date: "2026-10-31", homeGoals: null, awayGoals: null };
  const forecast = comparison.forecastNewSystem(match, results, 1580, 1490);
  assert.ok(forecast?.main?.market);
  assert.ok(forecast?.risk?.market);
  assert.equal(forecast.risk.supportsMain, true);
  assert.ok(forecast.risk.p < forecast.main.p);
  assert.ok(["normal", "cautious"].includes(forecast.main.confidence));
  assert.doesNotMatch(forecast.main.market, /^Skor\s|^İY\/MS\s/);
  assert.doesNotMatch(forecast.risk.market, /^Skor\s|^İY\/MS\s/);
  assert.equal(football.evaluateMarket(forecast.main.market, match, results[0]) === null, false);
});
