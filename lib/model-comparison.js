import { data, evaluateMarket, hasScore, teamKey } from "./football.js";

const OUTCOMES = ["MS1", "Beraberlik", "MS2"];
export const HYBRID_OLD_WEIGHT = 0.6;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const dateOf = (match) => String(match?.date || match?.kickoff || "").slice(0, 10);
const competitionKey = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("tr").replace(/[^a-z0-9]/g, "");
const displayTeamName = (name) => teamKey(name) === "corum" ? "Çorum" : name;

function asCompletedMatch(row, source) {
  const date = dateOf(row);
  const status = String(row?.status || "").toLocaleLowerCase("tr");
  const explicitlyIncomplete = /durdur|iptal|ertelen|tamamlanmad/.test(status);
  const explicitlyComplete = !status || /tamamlandı|completed|finished|\b(ft|aet|pen)\b/.test(status);
  if (!date || !hasScore(row) || !row.home || !row.away || explicitlyIncomplete || !explicitlyComplete) return null;
  return {
    ...row,
    home:displayTeamName(row.home),
    away:displayTeamName(row.away),
    id: String(row.id || row.matchId || `${source}-${date}-${teamKey(row.home)}-${teamKey(row.away)}`),
    date,
    time: String(row.time || String(row.kickoff || "").slice(11, 16) || ""),
    source,
  };
}

function matchIdentity(match) {
  return [match.date, competitionKey(match.competition), teamKey(match.home), teamKey(match.away)].join("|");
}

function uniqueCompletedMatches(...groups) {
  const rows = new Map();
  for (const group of groups) {
    for (const raw of group) {
      const match = asCompletedMatch(raw, raw.source || "historical");
      if (match) rows.set(matchIdentity(match), match);
    }
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
}

function teamRecent(matches, team, beforeDate) {
  const key = teamKey(team);
  return matches.filter((match) => {
    if (match.date >= beforeDate) return false;
    return teamKey(match.home) === key || teamKey(match.away) === key;
  }).slice(-5).map((match) => {
    const home = teamKey(match.home) === key;
    const goalsFor = Number(home ? match.homeGoals : match.awayGoals);
    const goalsAgainst = Number(home ? match.awayGoals : match.homeGoals);
    const points = goalsFor > goalsAgainst ? 3 : goalsFor === goalsAgainst ? 1 : 0;
    return { points, goalsFor, goalsAgainst, goalDifference: goalsFor - goalsAgainst };
  });
}

function average(rows, field) {
  return rows.length ? rows.reduce((sum, row) => sum + row[field], 0) / rows.length : 0;
}

function numericFeatures(match, history, homeElo, awayElo) {
  const beforeDate = dateOf(match);
  const homeRecent = teamRecent(history, match.home, beforeDate);
  const awayRecent = teamRecent(history, match.away, beforeDate);
  return [
    1,
    clamp((Number(homeElo || 1500) + 60 - Number(awayElo || 1500)) / 400, -2, 2),
    (average(homeRecent, "points") - average(awayRecent, "points")) / 3,
    clamp((average(homeRecent, "goalDifference") - average(awayRecent, "goalDifference")) / 4, -2, 2),
    average(homeRecent, "goalsFor") / 3,
    average(homeRecent, "goalsAgainst") / 3,
    average(awayRecent, "goalsFor") / 3,
    average(awayRecent, "goalsAgainst") / 3,
  ];
}

function softmax(logits) {
  const peak = Math.max(...logits);
  const exponentials = logits.map((value) => Math.exp(value - peak));
  const total = exponentials.reduce((sum, value) => sum + value, 0);
  return exponentials.map((value) => value / total);
}

function fitPoissonRegressions(examples, featureCount) {
  const means = [0, 1].map((side) => examples.reduce((sum, row) => sum + row.goals[side], 0) / examples.length);
  const weights = means.map((mean) => {
    const row = Array(featureCount).fill(0);
    row[0] = Math.log(Math.max(0.2, mean));
    return row;
  });
  const learningRate = 0.012;
  const regularization = 0.035;

  for (let step = 0; step < 900; step += 1) {
    const gradient = Array.from({ length: 2 }, () => Array(featureCount).fill(0));
    for (const example of examples) {
      for (let side = 0; side < 2; side += 1) {
        const linear = weights[side].reduce((sum, value, index) => sum + value * example.features[index], 0);
        const expected = clamp(Math.exp(clamp(linear, -2.3, 1.5)), 0.1, 4.5);
        const error = expected - example.goals[side];
        for (let feature = 0; feature < featureCount; feature += 1) {
          gradient[side][feature] += error * example.features[feature];
        }
      }
    }
    for (let side = 0; side < 2; side += 1) {
      for (let feature = 0; feature < featureCount; feature += 1) {
        const penalty = feature === 0 ? 0 : regularization * weights[side][feature];
        weights[side][feature] -= learningRate * (gradient[side][feature] / examples.length + penalty);
      }
    }
  }
  return weights;
}

function predictGoals(weights, features) {
  return weights.map((row) => {
    const linear = row.reduce((sum, value, index) => sum + value * features[index], 0);
    return clamp(Math.exp(clamp(linear, -2.3, 1.5)), 0.2, 4.3);
  });
}

function factorial(value) {
  let output = 1;
  for (let i = 2; i <= value; i += 1) output *= i;
  return output;
}

function poisson(lambda, goals) {
  return Math.exp(-lambda) * lambda ** goals / factorial(goals);
}

function scoreGrid(lambdaHome, lambdaAway) {
  const cells = [];
  let total = 0;
  for (let home = 0; home <= 9; home += 1) {
    for (let away = 0; away <= 9; away += 1) {
      const probability = poisson(lambdaHome, home) * poisson(lambdaAway, away);
      cells.push({ home, away, probability });
      total += probability;
    }
  }
  for (const cell of cells) cell.probability /= total;
  return cells;
}

const probabilityOf = (cells, predicate) => cells.reduce((sum, cell) => sum + (predicate(cell) ? cell.probability : 0), 0);
function marketEvents(home, away) {
  const events = [];
  const add = (market, predicate, family = "basic") => events.push({ market, predicate, family });
  const outcomes = [
    ["MS1", (cell) => cell.home > cell.away],
    ["Beraberlik", (cell) => cell.home === cell.away],
    ["MS2", (cell) => cell.home < cell.away],
  ];
  const totals = [];
  for (const line of [1.5, 2.5, 3.5, 4.5]) {
    const threshold = Math.floor(line) + 1;
    const over = [`${line} Üst`, (cell) => cell.home + cell.away >= threshold];
    const under = [`${line} Alt`, (cell) => cell.home + cell.away <= threshold - 1];
    totals.push(over, under);
    const family = line === 4.5 ? "riskOnly" : "basic";
    add(over[0], over[1], family);
    add(under[0], under[1], family);
  }
  const btts = [
    ["Karşılıklı gol: Evet", (cell) => cell.home > 0 && cell.away > 0],
    ["Karşılıklı gol: Hayır", (cell) => cell.home === 0 || cell.away === 0],
  ];
  for (const [market, predicate] of btts) add(market, predicate);

  const teamGoals = [];
  for (const [team, side] of [[home, "home"], [away, "away"]]) {
    for (const line of [0.5, 1.5]) {
      const threshold = Math.floor(line) + 1;
      const over = [`${team} ${line} Üst`, (cell) => cell[side] >= threshold];
      const under = [`${team} ${line} Alt`, (cell) => cell[side] <= threshold - 1];
      teamGoals.push({ team, side, line, ...{ over, under } });
      const family = line === 1.5 ? "team15" : "team05";
      add(over[0], over[1], family);
      add(under[0], under[1], family);
    }
  }

  const addCombo = (parts) => {
    const normalized = parts.map((part) => Array.isArray(part) ? { market: part[0], predicate: part[1] } : part);
    const predicate = (cell) => normalized.every((part) => part.predicate(cell));
    add(normalized.map((part) => part.market).join(" + "), predicate, "combo");
  };
  for (const outcome of outcomes) {
    for (const total of totals) addCombo([outcome, { market: total[0], predicate: total[1] }]);
    for (const goal of btts) addCombo([outcome, { market: goal[0], predicate: goal[1] }]);
  }
  for (const outcome of outcomes) {
    const side = outcome[0] === "MS1" ? "home" : outcome[0] === "MS2" ? "away" : null;
    if (!side) continue;
    for (const goal of teamGoals.filter((item) => item.side === side && item.line === 1.5)) {
      addCombo([outcome, { market: goal.over[0], predicate: goal.over[1] }]);
    }
  }
  return events;
}

function selectMain(cells, home, away) {
  const candidates = marketEvents(home, away).filter((event) => event.family !== "riskOnly").map((event) => ({
    ...event,
    p: probabilityOf(cells, event.predicate),
  }));
  const useful = candidates.filter((candidate) => candidate.p >= 0.55 && candidate.p <= 0.78);
  const pool = useful.length ? useful : candidates;
  const bestProbability = Math.max(...pool.map((candidate) => candidate.p));
  const closeCandidates = pool.filter((candidate) => candidate.p >= bestProbability - 0.12);
  const priority = { combo: 3, team15: 2, basic: 1, team05: 0 };
  const pick = closeCandidates.sort((a, b) => priority[b.family] - priority[a.family] || b.p - a.p || a.market.localeCompare(b.market, "tr"))[0];
  return { ...pick, confidence: pick.p < 0.6 ? "cautious" : "normal" };
}

function selectRisk(cells, main, home, away) {
  const exact = [...cells].sort((a, b) => b.probability - a.probability)[0];
  const candidates = [];
  const events = marketEvents(home, away);
  for (const event of events) {
    if (event.market === main.market || !event.predicate(exact)) continue;
    const p = probabilityOf(cells, event.predicate);
    if (p <= 0 || p >= main.p - 0.015) continue;
    if (probabilityOf(cells, (cell) => event.predicate(cell) && !main.predicate(cell)) > 0.000001) continue;
    candidates.push({ market: event.market, p, kind: event.family });
  }
  const outcomeEvents = [
    { market: "HMS 1 (-1)", predicate: (cell) => cell.home - cell.away >= 2 },
    { market: "HMS X (-1)", predicate: (cell) => cell.home - cell.away === 1 },
    { market: "HMS 2 (-1)", predicate: (cell) => cell.home - cell.away <= 0 },
    { market: "HMS 1 (+1)", predicate: (cell) => cell.home - cell.away >= 0 },
    { market: "HMS X (+1)", predicate: (cell) => cell.home - cell.away === -1 },
    { market: "HMS 2 (+1)", predicate: (cell) => cell.home - cell.away <= -2 },
  ];
  for (const event of outcomeEvents) {
    const p = probabilityOf(cells, event.predicate);
    if (event.predicate(exact) && p > 0 && p < main.p - 0.015 && probabilityOf(cells, (cell) => event.predicate(cell) && !main.predicate(cell)) < 0.000001) {
      candidates.push({ market: event.market, p, kind: "handicap" });
    }
  }

  const refinements = [];
  for (const event of events) {
    if (!event.predicate(exact)) continue;
    const parts = [...new Set([...main.market.split(" + "), ...event.market.split(" + ")])];
    if (parts.length <= main.market.split(" + ").length) continue;
    const predicate = (cell) => main.predicate(cell) && event.predicate(cell);
    const p = probabilityOf(cells, predicate);
    if (p > 0 && p < main.p - 0.015) refinements.push({ market: parts.join(" + "), p, kind: "refined" });
  }
  const allCandidates = [...new Map([...candidates, ...refinements].map((candidate) => [candidate.market, candidate])).values()];

  const target = Math.min(0.34, Math.max(0.20, main.p * 0.68));
  const maxRiskP = Math.min(0.46, main.p - 0.015);
  const minRiskP = Math.min(0.18, maxRiskP * 0.55);
  let pool = allCandidates.filter((candidate) => candidate.p >= minRiskP && candidate.p <= maxRiskP);
  if (!pool.length) pool = allCandidates.filter((candidate) => candidate.p > 0 && candidate.p < main.p - 0.015);
  const kindPriority = { refined: 0, combo: 1, handicap: 2, team15: 3, team05: 4, basic: 5 };
  pool.sort((a, b) => Math.abs(a.p - target) - Math.abs(b.p - target) || (kindPriority[a.kind] ?? 4) - (kindPriority[b.kind] ?? 4) || a.market.localeCompare(b.market, "tr"));
  return pool[0] ? { ...pool[0], supportsMain: true } : null;
}

const GOAL_MARKETS = [
  { id: "total15", label: "Toplam gol 1.5", kind: "total", line: 1.5, threshold: 2 },
  { id: "total25", label: "Toplam gol 2.5", kind: "total", line: 2.5, threshold: 3 },
  { id: "total35", label: "Toplam gol 3.5", kind: "total", line: 3.5, threshold: 4 },
  { id: "total45", label: "Toplam gol 4.5", kind: "total", line: 4.5, threshold: 5 },
  { id: "btts", label: "Karşılıklı gol", kind: "btts" },
  { id: "home05", label: "Ev sahibi 0.5 gol", kind: "home", threshold: 1 },
  { id: "home15", label: "Ev sahibi 1.5 gol", kind: "home", threshold: 2 },
  { id: "away05", label: "Deplasman 0.5 gol", kind: "away", threshold: 1 },
  { id: "away15", label: "Deplasman 1.5 gol", kind: "away", threshold: 2 },
];

function goalMarketProbability(cells, market) {
  if (market.kind === "total") return probabilityOf(cells, (cell) => cell.home + cell.away >= market.threshold);
  if (market.kind === "btts") return probabilityOf(cells, (cell) => cell.home > 0 && cell.away > 0);
  if (market.kind === "home") return probabilityOf(cells, (cell) => cell.home >= market.threshold);
  return probabilityOf(cells, (cell) => cell.away >= market.threshold);
}

function goalMarketActual(result, market) {
  const home = Number(result.homeGoals);
  const away = Number(result.awayGoals);
  if (market.kind === "total") return home + away >= market.threshold;
  if (market.kind === "btts") return home > 0 && away > 0;
  if (market.kind === "home") return home >= market.threshold;
  return away >= market.threshold;
}

let cachedLearnedModel;
function getLearnedModel() {
  if (cachedLearnedModel) return cachedLearnedModel;
  const trainingMatches = uniqueCompletedMatches(data.matches);
  const competitions = [...new Set(trainingMatches.map((match) => competitionKey(match.competition)))].sort();
  const featureCount = 8 + Math.max(0, competitions.length - 1);
  const addCompetitionFeatures = (features, competition) => {
    const key = competitionKey(competition);
    for (const known of competitions.slice(1)) features.push(key === known ? 1 : 0);
    return features;
  };
  const training = trainingMatches.map((match) => {
    const features = numericFeatures(match, trainingMatches, match.homeEloBefore, match.awayEloBefore);
    addCompetitionFeatures(features, match.competition);
    return { features, goals: [Number(match.homeGoals), Number(match.awayGoals)] };
  });
  cachedLearnedModel = {
    trainingMatches,
    competitions,
    featureCount,
    addCompetitionFeatures,
    weights: training.length >= 30 && featureCount >= 8 ? fitPoissonRegressions(training, featureCount) : null,
  };
  return cachedLearnedModel;
}

export function forecastNewSystem(match, history = [], homeElo = 1500, awayElo = 1500) {
  const learnedModel = getLearnedModel();
  if (!learnedModel.weights || !match?.home || !match?.away || !dateOf(match)) return null;
  const histories = uniqueCompletedMatches(learnedModel.trainingMatches, history);
  const features = numericFeatures(match, histories, homeElo, awayElo);
  learnedModel.addCompetitionFeatures(features, match.competition);
  const lambdas = predictGoals(learnedModel.weights, features);
  const cells = scoreGrid(lambdas[0], lambdas[1]);
  const outcomes = [
    probabilityOf(cells, (cell) => cell.home > cell.away),
    probabilityOf(cells, (cell) => cell.home === cell.away),
    probabilityOf(cells, (cell) => cell.home < cell.away),
  ];
  const exact = [...cells].sort((a, b) => b.probability - a.probability)[0];
  const main = selectMain(cells, match.home, match.away);
  const risk = selectRisk(cells, main, match.home, match.away);
  return { lh: lambdas[0], la: lambdas[1], exact:{x:exact.home,y:exact.away}, probs: Object.fromEntries(OUTCOMES.map((key, index) => [key, outcomes[index]])), main, risk };
}

export function forecastHybridSystem(match, history = [], homeElo = 1500, awayElo = 1500, oldForecast = null) {
  const learned = forecastNewSystem(match, history, homeElo, awayElo);
  if (!learned) return null;
  const old = oldForecast || null;
  const oldGrid = old && Number.isFinite(Number(old.lh)) && Number.isFinite(Number(old.la)) ? scoreGrid(Number(old.lh), Number(old.la)) : null;
  const learnedGrid = scoreGrid(learned.lh, learned.la);
  const cells = oldGrid ? oldGrid.map((cell, index) => ({...cell, probability: HYBRID_OLD_WEIGHT * cell.probability + (1 - HYBRID_OLD_WEIGHT) * learnedGrid[index].probability})) : learnedGrid;
  const outcomes = [probabilityOf(cells,c=>c.home>c.away),probabilityOf(cells,c=>c.home===c.away),probabilityOf(cells,c=>c.home<c.away)];
  const main = selectMain(cells, match.home, match.away);
  const risk = selectRisk(cells, main, match.home, match.away);
  return {lh:oldGrid?HYBRID_OLD_WEIGHT*Number(old.lh)+(1-HYBRID_OLD_WEIGHT)*learned.lh:learned.lh,la:oldGrid?HYBRID_OLD_WEIGHT*Number(old.la)+(1-HYBRID_OLD_WEIGHT)*learned.la:learned.la,probs:Object.fromEntries(OUTCOMES.map((key,index)=>[key,outcomes[index]])),main,risk,oldWeight:oldGrid?HYBRID_OLD_WEIGHT:0};
}

function outcomeIndex(match) {
  const home = Number(match.homeGoals);
  const away = Number(match.awayGoals);
  return home > away ? 0 : home === away ? 1 : 2;
}

function evaluateOutcome(rows, field) {
  if (!rows.length) return { matches: 0, hits: 0, accuracy: null, brier: null, logLoss: null };
  let hits = 0;
  let brierTotal = 0;
  let logLossTotal = 0;
  for (const row of rows) {
    const probabilities = row[field];
    const actual = outcomeIndex(row.result);
    const predicted = probabilities.indexOf(Math.max(...probabilities));
    if (predicted === actual) hits += 1;
    for (let index = 0; index < 3; index += 1) brierTotal += (probabilities[index] - (index === actual ? 1 : 0)) ** 2;
    logLossTotal -= Math.log(Math.max(1e-15, probabilities[actual]));
  }
  return { matches: rows.length, hits, accuracy: hits / rows.length, brier: brierTotal / rows.length, logLoss: logLossTotal / rows.length };
}

function evaluateGoalMarket(rows, model, market) {
  let hits = 0;
  let brier = 0;
  let logLoss = 0;
  for (const row of rows) {
    const predicted = row.goalMarkets[market.id][model];
    const actual = row.goalMarkets[market.id].actual;
    if ((predicted >= 0.5) === actual) hits += 1;
    brier += (predicted - (actual ? 1 : 0)) ** 2;
    logLoss -= Math.log(Math.max(1e-15, actual ? predicted : 1 - predicted));
  }
  return rows.length ? { matches: rows.length, hits, accuracy: hits / rows.length, brier: brier / rows.length, logLoss: logLoss / rows.length } : { matches: 0, hits: 0, accuracy: null, brier: null, logLoss: null };
}

function evaluateSelections(rows, activeField, learnedField) {
  const common = rows.filter((row) => row[activeField]?.hit !== null && row[activeField]?.hit !== undefined && row[learnedField]?.hit !== null && row[learnedField]?.hit !== undefined);
  const summarize = (field, includeCautious = false) => {
    const hits = common.filter((row) => row[field].hit).length;
    const cautious = includeCautious ? common.filter((row) => row[learnedField]?.confidence === "cautious").length : undefined;
    return { matches: common.length, hits, accuracy: common.length ? hits / common.length : null, cautious };
  };
  return { active: summarize(activeField), learned: summarize(learnedField, true) };
}

function categoryWinner(activeValue, learnedValue, lowerIsBetter) {
  if (!Number.isFinite(activeValue) || !Number.isFinite(learnedValue)) return "unavailable";
  const difference = activeValue - learnedValue;
  if (Math.abs(difference) < 1e-9) return "tie";
  return (lowerIsBetter ? difference < 0 : difference > 0) ? "active" : "learned";
}

export function compareCompletedModels(activeForecastRecords = [], completedResults = [], filters = {}) {
  const learnedModel = getLearnedModel();
  const trainingMatches = learnedModel.trainingMatches;
  const liveResults = completedResults
    .filter((result) => String(result.date || "") > data.asOf && hasScore(result))
    .filter((result) => (!filters.from || result.date >= filters.from) && (!filters.to || result.date <= filters.to))
    .filter((result) => !filters.competition || filters.competition === "all" || competitionKey(result.competition) === competitionKey(filters.competition))
    .map((result) => asCompletedMatch(result, "live"))
    .filter(Boolean);
  const activeById = new Map(activeForecastRecords.map((record) => [String(record.matchId), record]));
  const histories = uniqueCompletedMatches(trainingMatches, liveResults);
  if (!learnedModel.weights) {
    return { trainingMatches: trainingMatches.length, evaluationMatches: 0, models: null, rows: [], goalMarkets: [], score: null, unavailable: "Yeni sistem için yeterli geçmiş maç bulunamadı." };
  }

  const rows = liveResults.map((result) => {
    const record = activeById.get(String(result.id)) || activeForecastRecords.find((item) => String(item.matchId) === String(result.matchId));
    const forecast = record?.forecast;
    if (!forecast?.probs || !OUTCOMES.every((key) => Number.isFinite(Number(forecast.probs[key])))) return null;
    const activeProbs = OUTCOMES.map((key) => Number(forecast.probs[key]));
    const savedLearned=record?.comparison?.learned,savedHybrid=record?.comparison?.hybrid;
    const features = numericFeatures(result, histories, forecast.homeElo, forecast.awayElo);
    learnedModel.addCompetitionFeatures(features, result.competition);
    const lambdas = savedLearned&&Number.isFinite(Number(savedLearned.lh))?[Number(savedLearned.lh),Number(savedLearned.la)]:predictGoals(learnedModel.weights, features);
    const learnedGrid = scoreGrid(lambdas[0], lambdas[1]);
    const activeLambdas = [Number(forecast.lh), Number(forecast.la)];
    const activeGrid = activeLambdas.every(Number.isFinite) ? scoreGrid(activeLambdas[0], activeLambdas[1]) : null;
    const hybridGrid = activeGrid ? activeGrid.map((cell,index)=>({...cell,probability:HYBRID_OLD_WEIGHT*cell.probability+(1-HYBRID_OLD_WEIGHT)*learnedGrid[index].probability})) : learnedGrid;
    const learnedProbs = savedLearned?.probs?OUTCOMES.map(key=>Number(savedLearned.probs[key])):[
      probabilityOf(learnedGrid, (cell) => cell.home > cell.away),
      probabilityOf(learnedGrid, (cell) => cell.home === cell.away),
      probabilityOf(learnedGrid, (cell) => cell.home < cell.away),
    ];
    const marketDefs = GOAL_MARKETS.map((market) => ({ ...market, label: market.label.replace("Ev sahibi", result.home).replace("Deplasman", result.away) }));
    const goalMarkets = {};
    for (const market of marketDefs) {
      const learnedProbability = goalMarketProbability(learnedGrid, market);
      const activeProbability = activeGrid ? goalMarketProbability(activeGrid, market) : null;
      goalMarkets[market.id] = { active: activeProbability, learned: learnedProbability, hybrid:goalMarketProbability(hybridGrid,market), actual: goalMarketActual(result, market) };
    }

    const learnedMain = savedLearned?.main?{...savedLearned.main}:selectMain(learnedGrid, result.home, result.away);
    const learnedRisk = savedLearned?.risk?{...savedLearned.risk}:selectRisk(learnedGrid, learnedMain, result.home, result.away);
    const hybridMain=savedHybrid?.main?{...savedHybrid.main}:selectMain(hybridGrid,result.home,result.away),hybridRisk=savedHybrid?.risk?{...savedHybrid.risk}:selectRisk(hybridGrid,hybridMain,result.home,result.away);
    const activeMain = forecast.main ? { ...forecast.main } : null;
    const activeRisk = forecast.risk ? { ...forecast.risk } : null;
    for (const pick of [activeMain, activeRisk]) {
      if (pick && pick.hit === undefined) pick.hit = evaluateMarket(pick.market, result, result);
    }
    if (learnedMain) learnedMain.hit = evaluateMarket(learnedMain.market, result, result);
    if (learnedRisk) learnedRisk.hit = evaluateMarket(learnedRisk.market, result, result);
    if(hybridMain)hybridMain.hit=evaluateMarket(hybridMain.market,result,result);
    if(hybridRisk)hybridRisk.hit=evaluateMarket(hybridRisk.market,result,result);

    return {
      matchId: String(result.id), date: result.date, time: result.time, competition: result.competition,
      home: result.home, away: result.away, result,
      activeProbs, learnedProbs, hybridProbs:[probabilityOf(hybridGrid,c=>c.home>c.away),probabilityOf(hybridGrid,c=>c.home===c.away),probabilityOf(hybridGrid,c=>c.home<c.away)], lambdas,
      goalMarkets, marketDefs,
      activeMain, learnedMain, hybridMain, activeRisk, learnedRisk, hybridRisk,
    };
  }).filter(Boolean);

  const goalMarkets = GOAL_MARKETS.map((market) => ({
    ...market,
    active: evaluateGoalMarket(rows, "active", market),
    learned: evaluateGoalMarket(rows, "learned", market),
    hybrid: evaluateGoalMarket(rows,"hybrid",market),
  }));
  const activeOutcome = evaluateOutcome(rows, "activeProbs");
  const learnedOutcome = evaluateOutcome(rows, "learnedProbs");
  const hybridOutcome=evaluateOutcome(rows,"hybridProbs");
  const activeGoalAggregate = rows.length ? {
    matches: rows.length,
    brier: goalMarkets.reduce((sum, market) => sum + market.active.brier, 0) / goalMarkets.length,
    logLoss: goalMarkets.reduce((sum, market) => sum + market.active.logLoss, 0) / goalMarkets.length,
  } : { matches: 0, brier: null, logLoss: null };
  const learnedGoalAggregate = rows.length ? {
    matches: rows.length,
    brier: goalMarkets.reduce((sum, market) => sum + market.learned.brier, 0) / goalMarkets.length,
    logLoss: goalMarkets.reduce((sum, market) => sum + market.learned.logLoss, 0) / goalMarkets.length,
  } : { matches: 0, brier: null, logLoss: null };
  const hybridGoalAggregate=rows.length?{matches:rows.length,brier:goalMarkets.reduce((sum,market)=>sum+market.hybrid.brier,0)/goalMarkets.length,logLoss:goalMarkets.reduce((sum,market)=>sum+market.hybrid.logLoss,0)/goalMarkets.length}:{matches:0,brier:null,logLoss:null};
  const mainSelections = evaluateSelections(rows, "activeMain", "learnedMain");
  const riskSelections = evaluateSelections(rows, "activeRisk", "learnedRisk");
  const mainCounts=field=>{const scored=rows.filter(row=>row[field]?.hit!==null&&row[field]?.hit!==undefined);return{matches:scored.length,hits:scored.filter(row=>row[field].hit).length,accuracy:scored.length?scored.filter(row=>row[field].hit).length/scored.length:null};};
  const hybridMainStats=mainCounts("hybridMain"),hybridRiskStats=mainCounts("hybridRisk");
  const categories = {
    oneXtwo: categoryWinners({active:activeOutcome.brier,learned:learnedOutcome.brier,hybrid:hybridOutcome.brier},true),
    goals: categoryWinners({active:activeGoalAggregate.brier,learned:learnedGoalAggregate.brier,hybrid:hybridGoalAggregate.brier},true),
    main: categoryWinners({active:mainSelections.active.accuracy,learned:mainSelections.learned.accuracy,hybrid:hybridMainStats.accuracy},false),
    risk: categoryWinners({active:riskSelections.active.accuracy,learned:riskSelections.learned.accuracy,hybrid:hybridRiskStats.accuracy},false),
  };
  const points = { active: 0, learned: 0, hybrid:0 };
  for (const winners of Object.values(categories)) for(const winner of winners) points[winner]+=1/winners.length;

  return {
    trainingMatches: trainingMatches.length,
    evaluationMatches: rows.length,
    models: {
      active: { ...activeOutcome, goals: activeGoalAggregate, main: mainSelections.active, risk: riskSelections.active },
      learned: { ...learnedOutcome, goals: learnedGoalAggregate, main: mainSelections.learned, risk: riskSelections.learned },
      hybrid:{...hybridOutcome,goals:hybridGoalAggregate,main:hybridMainStats,risk:hybridRiskStats},
    },
    goalMarkets,
    rows,
    outcomes: OUTCOMES,
    score: { points, categories },
  };
}

function categoryWinners(values, lowerIsBetter){
  const entries=Object.entries(values).filter(([,value])=>Number.isFinite(value));
  if(!entries.length)return [];
  const best=lowerIsBetter?Math.min(...entries.map(([,value])=>value)):Math.max(...entries.map(([,value])=>value));
  return entries.filter(([,value])=>Math.abs(value-best)<1e-9).map(([key])=>key);
}
