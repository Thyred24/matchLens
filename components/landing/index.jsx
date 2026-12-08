import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";
import { TeamCrest } from "@/components/team-crest";
import { LandingHeader } from "./landing-header";
import { HeroPitch } from "./hero-scene";
import { CountUp, EloRace, RevealObserver } from "./motion";
import { ProductPreview, TypedText } from "./interactive";
import { PricingCards } from "@/components/pricing";
import { FREE_COMPETITION, FREE_DAILY_UNLOCKS, TRIAL_DAYS } from "@/lib/plans.mjs";
import { createI18n } from "@/lib/i18n/index.mjs";
import { richText } from "@/lib/i18n/rich.mjs";
import { LanguageSwitcher } from "@/components/i18n";
import "./landing.css";

const RING = 2 * Math.PI * 70;
const pct1 = (v) => (Number.isFinite(v) ? v * 100 : 0);
// Server component: `L` is the i18n bundle for the visitor's language (createI18n), passed to each section.
const dateShort = (L, d) => (d ? L.fmt.date(d, { day: "numeric", month: "short" }) : "—");
/** Percent count-up: Turkish writes %61,2, English writes 61.2%. */
const pctAffix = (L) => (L.locale === "tr" ? { prefix: "%" } : { suffix: "%" });

/* ----------------------------------------------------------------- Hero card */
function PerformanceCard({ L, perf, sample, leader }) {
  const { t, fmt } = L;
  if (!perf) {
    return (
      <div className="pc card">
        <span className="eyebrow">{t("landing.perfTitle")}</span>
        <p className="muted small" style={{ marginTop: 12 }}>{t("landing.perfEmpty")}</p>
      </div>
    );
  }
  const p = perf.main.accuracy;
  return (
    <div className="pc-wrap">
      <div className="pc card">
        <div className="pc__head">
          <div>
            <span className="eyebrow">{t("landing.perfHead")}</span>
            <p className="subtle xs" style={{ marginTop: 4 }}>{t("landing.perfModel", { from: dateShort(L, perf.from), to: dateShort(L, perf.to) })}</p>
          </div>
          <span className="badge badge--mint badge--dot">{t("landing.matchesN", { n: perf.evaluated })}</span>
        </div>
        <div className="pc__body">
          <div className="pc__ring" style={{ "--c": RING, "--o": RING * (1 - p) }}>
            <svg viewBox="0 0 160 160" aria-hidden="true">
              <defs><linearGradient id="pcRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#0fa37f" /><stop offset="55%" stopColor="#13b8a4" /><stop offset="100%" stopColor="#3561f2" /></linearGradient></defs>
              <circle cx="80" cy="80" r="70" className="pc__track" />
              <circle cx="80" cy="80" r="70" className="pc__value" />
            </svg>
            <div className="pc__label">
              <CountUp className="pc__pct" value={pct1(p)} decimals={1} {...pctAffix(L)} delay={500} duration={1900} />
              <span className="num">{perf.main.hits}/{perf.main.matches}</span>
            </div>
          </div>
          <dl className="pc__stats">
            {[[t("landing.riskPick"), perf.risk.accuracy, `${perf.risk.hits}/${perf.risk.matches}`, "amber"], [t("landing.oneXtwo"), perf.oneXtwo.accuracy, `${perf.oneXtwo.hits}/${perf.oneXtwo.matches}`, "blue"]].map(([label, value, sub, tone], i) => (
              <div key={label} style={{ "--i": i }}>
                <dt>{label}</dt>
                <dd><b className="num">{fmt.percent(value)}</b><span className="num">{sub}</span></dd>
                <div className={`pc__mini pc__mini--${tone}`}><span style={{ "--w": `${pct1(value)}%` }} /></div>
              </div>
            ))}
            <div style={{ "--i": 2 }}>
              <dt>{t("landing.brier")}</dt>
              <dd><b className="num">{fmt.decimal(perf.brier, 3)}</b><span>{t("landing.lowerBetter")}</span></dd>
            </div>
          </dl>
        </div>
        <div className="pc__recent">
          <div className="row row--between"><small>{t("landing.lastN", { n: perf.recent.length })}</small><small className="subtle">{t("landing.hitMiss")}</small></div>
          <div className="pc__dots">
            {perf.recent.map((r, i) => (
              <span key={`${r.home}-${r.date}-${i}`} className={`pc__dot ${r.hit === true ? "is-hit" : r.hit === false ? "is-miss" : ""}`} style={{ "--i": i }} title={`${r.home} – ${r.away}: ${L.market(r.market, r)}`} />
            ))}
          </div>
        </div>
        <div className="pc__leagues">
          {perf.leagues.slice(0, 4).map((l, i) => (
            <div key={l.name} className="pc__league" style={{ "--i": i }}>
              <span className="truncate">{l.name}</span>
              <div className="pc__league-bar"><span style={{ "--w": `${pct1(l.accuracy)}%` }} /></div>
              <b className="num">{fmt.percent(l.accuracy)}</b>
            </div>
          ))}
        </div>
        <p className="pc__note">{t("landing.perfNote")}</p>
      </div>
      {sample?.forecast?.main && (
        <div className="float-chip float-chip--a">
          <span className="float-chip__icon"><Icon name="target" /></span>
          <div>
            <small>{sample.kind === "upcoming" ? t("landing.nextMatch") : t("landing.sampleMatch")} · {sample.match.competition}</small>
            <strong className="truncate">{sample.match.home} – {sample.match.away}</strong>
            <span>{L.market(sample.forecast.main.market, sample.match)} <b className="num">{fmt.percent(sample.forecast.main.p)}</b></span>
          </div>
        </div>
      )}
      {leader && (
        <div className="float-chip float-chip--b">
          <TeamCrest name={leader.team} size={36} appearance="tile" />
          <div><small>{t("landing.eloLeader")}</small><strong>{leader.team}</strong></div>
          <b className="num">{fmt.elo(leader.elo)}</b>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------- Preview panels */
function PreviewDashboard({ L, snapshot }) {
  const { t, fmt } = L;
  const leader = snapshot.top[0];
  return (
    <div className="ppd">
      <div className="ppd__leader">
        <span className="leader-rank">#1</span>
        <small>{t("landing.eloLeader")}</small>
        {leader && <div className="row" style={{ "--gap": "14px" }}><TeamCrest name={leader.team} size={54} appearance="hero" /><div><strong>{leader.team}</strong><span className="num">{fmt.elo(leader.elo)} Elo</span></div></div>}
      </div>
      <div className="ppd__table">
        <small className="ppd__title">{t("landing.eloTop5")}</small>
        {snapshot.top.slice(0, 5).map((row, i) => (
          <div key={row.team} className="ppd__row" style={{ "--i": i }}>
            <span className={`rank-badge ${i < 3 ? `rank-badge--${i + 1}` : ""}`}>{i + 1}</span>
            <TeamCrest name={row.team} size={28} appearance="tile" />
            <span className="truncate">{row.team}</span>
            <b className="num">{fmt.elo(row.elo)}</b>
          </div>
        ))}
      </div>
      <div className="ppd__fixtures">
        <small className="ppd__title">{t("landing.upcoming")}</small>
        <div className="ppd__chips">
          {snapshot.upcoming.slice(0, 4).map((m, i) => (
            <div key={m.id} className="ppd__chip" style={{ "--i": i }}>
              <span className="truncate">{m.competition}</span>
              <strong className="truncate">{m.home} – {m.away}</strong>
              <em className="num">{dateShort(L, m.date)} · {m.time || "—"}</em>
            </div>
          ))}
          {!snapshot.upcoming.length && <p className="subtle small">{t("landing.noUpcoming")}</p>}
        </div>
      </div>
    </div>
  );
}

function PreviewAnalysis({ L, sample, grid }) {
  const { t, fmt } = L;
  if (!sample) return <p className="muted small" style={{ padding: 24 }}>{t("landing.noSample")}</p>;
  const { match, forecast } = sample;
  const probs = forecast.probs || {};
  const top = grid?.top || [];
  const topMax = top[0]?.p || 1;
  return (
    <div className="ppa">
      <div className="ppa__match">
        <div><TeamCrest name={match.home} size={52} appearance="tile" /><strong>{match.home}</strong><span className="num">{fmt.elo(sample.homeElo)}</span></div>
        <span className="vs-chip">VS</span>
        <div><TeamCrest name={match.away} size={52} appearance="tile" /><strong>{match.away}</strong><span className="num">{fmt.elo(sample.awayElo)}</span></div>
      </div>
      <div className="ppa__grid">
        <div className="pick-main" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
          <div><small>{t("landing.mainPick")}</small><strong>{L.market(forecast.main?.market, match)}</strong></div>
          <div className="pick-main__prob"><small>{t("landing.probability")}</small><strong>{fmt.percent(forecast.main?.p)}</strong></div>
        </div>
        {forecast.risk && (
          <div className="risk-pick"><span className="risk-pick__icon"><Icon name="arrowUpRight" /></span><div style={{ minWidth: 0 }}><small>{t("landing.riskPick")}</small><strong>{L.market(forecast.risk.market, match)}</strong></div><div className="risk-pick__prob"><small>{t("landing.probability")}</small><strong>{fmt.percent(forecast.risk.p)}</strong></div></div>
        )}
        <div className="ppa__probs">
          {[[t("common.home_side"), probs.MS1, ""], [t("common.draw"), probs.Beraberlik, "blue"], [t("common.away_side"), probs.MS2, "violet"]].map(([label, value, tone]) => (
            <div key={label} className="prob-row"><span className="prob-row__label">{label}</span><div className={`bar ${tone ? `bar--${tone}` : ""}`}><span style={{ "--value": `${pct1(value)}%` }} /></div><span className="prob-row__value">{fmt.percent(value)}</span></div>
          ))}
        </div>
        <div className="ppa__bars">
          {top.map((cell, i) => (
            <div key={`${cell.x}-${cell.y}`} className={`ppa__bar ${i === 0 ? "is-top" : ""}`} style={{ "--h": `${Math.max(10, (cell.p / topMax) * 100)}%`, "--i": i }}>
              <span className="num">{fmt.percent0(cell.p)}</span><i /><em className="num">{cell.x}-{cell.y}</em>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PreviewElo({ L, snapshot }) {
  const { fmt } = L;
  const rows = snapshot.race;
  const max = Math.max(...rows.map((r) => r.elo)), min = Math.min(...rows.map((r) => r.elo)) - 60;
  return (
    <div className="ppe">
      {rows.map((r, i) => (
        <div key={r.team} className="ppe__row" style={{ "--i": i }}>
          <span className={`rank-badge ${i < 3 ? `rank-badge--${i + 1}` : ""}`}>{i + 1}</span>
          <TeamCrest name={r.team} size={30} appearance="tile" />
          <span className="truncate">{r.team}</span>
          <div className="ppe__bar"><span style={{ "--w": `${((r.elo - min) / (max - min)) * 100}%` }} /></div>
          <b className="num">{fmt.elo(r.elo)}</b>
          <em className={`num ${r.elo - r.baseline > 0 ? "text-green" : r.elo - r.baseline < 0 ? "text-red" : "subtle"}`}>{Math.round(r.elo - r.baseline) > 0 ? "+" : ""}{Math.round(r.elo - r.baseline)}</em>
        </div>
      ))}
    </div>
  );
}

function PreviewPerformance({ L, perf }) {
  const { t, fmt } = L;
  if (!perf) return <p className="muted small" style={{ padding: 24 }}>{t("landing.noEval")}</p>;
  return (
    <div className="ppp">
      <div className="ppp__cards">
        {[[t("landing.mainPick"), perf.main, "mint"], [t("landing.riskPick"), perf.risk, "amber"], [t("landing.oneXtwo"), perf.oneXtwo, "blue"]].map(([label, s, tone], i) => (
          <div key={label} className={`ppp__card ppp__card--${tone}`} style={{ "--i": i }}>
            <small>{label}</small>
            <strong className="num">{fmt.percent(s.accuracy)}</strong>
            <span className="num">{s.hits}/{s.matches} · {t("landing.matchesN", { n: s.matches })}</span>
            <div className={`bar ${tone === "amber" ? "bar--amber" : tone === "blue" ? "bar--blue" : ""}`}><span style={{ "--value": `${pct1(s.accuracy)}%` }} /></div>
          </div>
        ))}
      </div>
      <div className="ppp__leagues">
        <small className="ppd__title">{t("landing.byLeague")}</small>
        {perf.leagues.map((l, i) => (
          <div key={l.name} className="pc__league" style={{ "--i": i }}>
            <span className="truncate">{l.name}</span>
            <div className="pc__league-bar"><span style={{ "--w": `${pct1(l.accuracy)}%` }} /></div>
            <b className="num">{l.hits}/{l.matches}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Sections */
function ScoreHeatmap({ L, sample, grid }) {
  const { t, fmt } = L;
  if (!sample || !grid) return <div className="card card--pad-lg"><p className="muted small">{t("landing.heatNoSample")}</p></div>;
  const best = grid.top[0];
  return (
    <div className="ls-visual card" data-animate>
      <div className="row row--between" style={{ marginBottom: 14 }}>
        <span className="eyebrow">{t("landing.heatTitle")}</span>
        <span className="subtle xs truncate">{sample.match.home} – {sample.match.away}</span>
      </div>
      <div className="heat">
        <span className="heat__axis heat__axis--y">{t("landing.goalsAxis", { team: sample.match.home })}</span>
        <div className="heat__grid" style={{ "--n": grid.size }}>
          <span className="heat__corner" />
          {Array.from({ length: grid.size }, (_, y) => <span key={`h${y}`} className="heat__colhead num">{y}</span>)}
          {Array.from({ length: grid.size }, (_, x) => [
            <span key={`r${x}`} className="heat__rowhead num">{x}</span>,
            ...Array.from({ length: grid.size }, (_, y) => {
              const cell = grid.cells.find((c) => c.x === x && c.y === y);
              const isBest = best && best.x === x && best.y === y;
              return <span key={`${x}-${y}`} className={`heat__cell ${isBest ? "is-best" : ""}`} style={{ "--s": (cell.p / grid.max).toFixed(3), "--i": x + y }} title={`${x}-${y}: ${fmt.percent(cell.p)}`}>{cell.p >= 0.04 ? Math.round(cell.p * 100) : ""}</span>;
            }),
          ])}
        </div>
        <span className="heat__axis heat__axis--x">{t("landing.goalsAxis", { team: sample.match.away })}</span>
      </div>
      <div className="grid-3" style={{ "--gap": "10px", marginTop: 16 }}>
        <div className="metric"><small>{t("landing.homeXg")}</small><strong className="text-mint"><CountUp value={sample.forecast.lh} decimals={2} /></strong></div>
        <div className="metric"><small>{t("landing.likelyScore")}</small><strong>{best.x}–{best.y}</strong></div>
        <div className="metric"><small>{t("landing.awayXg")}</small><strong className="text-blue"><CountUp value={sample.forecast.la} decimals={2} /></strong></div>
      </div>
    </div>
  );
}

function Orbit({ names, label }) {
  return (
    <div className="orbit" data-animate aria-hidden="true">
      <div className="orbit__ring orbit__ring--1" />
      <div className="orbit__ring orbit__ring--2" />
      <div className="orbit__spin">
        {names.map((name, i) => (
          <div key={name} className="orbit__node" style={{ "--a": `${(360 / names.length) * i}deg` }}>
            <span><Icon name="ball" /> {name}</span>
          </div>
        ))}
      </div>
      <div className="orbit__core"><img src="/matchlens-logo-light.png" alt="" width="110" height="37" /><small>{label}</small></div>
    </div>
  );
}

const FEATURE_ICONS = ["trophy", "target", "layers", "chart", "search", "shield"];
const STEP_ICONS = ["download", "database", "trophy", "target"];

export function Landing({ snapshot, signedIn, locale = "tr" }) {
  const L = createI18n(locale);
  const { t, fmt } = L;
  const { stats, sample, top, performance: perf } = snapshot;
  const primary = signedIn ? { href: "/dashboard", label: t("landing.ctaDashboard") } : { href: "/register", label: t("landing.ctaRegister") };
  const planVars = { league: FREE_COMPETITION, n: FREE_DAILY_UNLOCKS, price: L.price.label, days: TRIAL_DAYS };
  const chips = [...stats.competitionNames, ...stats.competitionNames];
  const tabs = [
    { id: "dashboard", path: "dashboard", label: t("landing.tabDashboard"), icon: "grid", content: <PreviewDashboard L={L} snapshot={snapshot} /> },
    { id: "analysis", path: "analysis", label: t("landing.tabAnalysis"), icon: "target", content: <PreviewAnalysis L={L} sample={sample} grid={snapshot.scoreGrid} /> },
    { id: "elo", path: "elo", label: t("landing.tabElo"), icon: "trophy", content: <PreviewElo L={L} snapshot={snapshot} /> },
    { id: "performance", path: "performance", label: t("landing.tabPerformance"), icon: "chart", content: <PreviewPerformance L={L} perf={perf} /> },
  ];
  return (
    <div className="lp3">
      <RevealObserver />
      <div className="lp3-mesh" aria-hidden="true"><i /><i /><i /></div>
      <LandingHeader signedIn={signedIn} />
      <main id="main">
        {/* ------------------------------------------------------------ Hero */}
        <section className="hero container" aria-labelledby="hero-title">
          <div className="hero__copy">
            <span className="hero__chip rise" style={{ "--i": 0 }}><span className="hero__chip-dot" /> {perf ? t("landing.heroChipMeasured", { n: perf.evaluated }) : t("landing.heroChipDefault")}</span>
            <h1 id="hero-title" className="hero__title rise" style={{ "--i": 1 }}>
              {t("landing.headline1")}<br />
              <TypedText phrases={t("landing.headlinePhrases")} className="gradient-text" />
            </h1>
            <p className="hero__lead rise" style={{ "--i": 2 }}>
              {t("landing.heroLead", { teams: stats.teams })}
            </p>
            <div className="hero__ctas rise" style={{ "--i": 3 }}>
              <NextLink href={primary.href} className="btn btn--primary btn--lg">{primary.label} <Icon name="arrowRight" /></NextLink>
              <a href="#onizleme" className="btn btn--lg">{t("landing.ctaPreview")}</a>
            </div>
            <ul className="hero__ticks rise" style={{ "--i": 4 }}>
              <li><Icon name="checkCircle" /> {t("landing.tickFree")}</li>
              <li><Icon name="checkCircle" /> {t("landing.tickNoBetting")}</li>
              <li><Icon name="checkCircle" /> {t("landing.tickReal")}</li>
            </ul>
          </div>
          <div className="hero__visual rise" style={{ "--i": 2 }}>
            <HeroPitch />
            <PerformanceCard L={L} perf={perf} sample={sample} leader={top[0]} />
          </div>
        </section>

        {/* ---------------------------------------------------- Competitions */}
        <section className="comp" aria-label={t("landing.compLabel")}>
          <p className="comp__title">{t("landing.compTitle", { n: stats.competitions })}</p>
          <div className="comp__marquee">
            <div className="comp__track">
              {chips.map((name, i) => <span key={`${name}-${i}`} className="comp__chip" aria-hidden={i >= stats.competitionNames.length ? "true" : undefined}><Icon name="ball" /> {name}</span>)}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------- Product preview */}
        <section id="onizleme" className="sec container">
          <div className="sec__head" data-animate>
            <span className="eyebrow">{t("landing.productEyebrow")}</span>
            <h2 className="sec__title">{t("landing.productTitle")}</h2>
            <p>{t("landing.productText")}</p>
          </div>
          <ProductPreview tabs={tabs} label={t("landing.previewTabs")} />
        </section>

        {/* ----------------------------------------------------------- Stats */}
        <section className="container" aria-label={t("landing.statsLabel")}>
          <div className="ls-stats" data-animate>
            <div className="ls-stat card"><span className="stat__label">{t("landing.statTeams")}</span><CountUp className="ls-stat__value" value={stats.teams} /><span className="stat__hint">{t("landing.statTeamsHint")}</span></div>
            <div className="ls-stat card"><span className="stat__label">{t("landing.statComps")}</span><CountUp className="ls-stat__value" value={stats.competitions} duration={900} /><span className="stat__hint">{t("landing.statCompsHint")}</span></div>
            <div className="ls-stat card"><span className="stat__label">{t("landing.statHistory")}</span><CountUp className="ls-stat__value" value={stats.historyMatches} /><span className="stat__hint">{t("landing.statHistoryHint")}</span></div>
            <div className="ls-stat card"><span className="stat__label">{snapshot.live ? t("landing.statSynced") : t("landing.statStart")}</span>{snapshot.live ? <CountUp className="ls-stat__value" value={stats.liveResults} /> : <span className="ls-stat__value" style={{ fontSize: "1.4rem" }}>{fmt.date(snapshot.asOf)}</span>}<span className="stat__hint">{snapshot.live ? t("landing.statUpcoming", { n: stats.upcoming }) : t("landing.statSince")}</span></div>
          </div>
        </section>

        {/* ----------------------------------------------------------- Orbit */}
        <section className="sec container orbit-sec">
          <div className="orbit-sec__copy" data-animate>
            <span className="eyebrow">{t("landing.orbitEyebrow")}</span>
            <h2 className="sec__title" style={{ textAlign: "left" }}>{t("landing.orbitTitle")}</h2>
            <p className="muted">{t("landing.orbitText")}</p>
            <ul className="bullet-list" style={{ marginTop: 18 }}>
              {t("landing.orbitBullets").map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
          <Orbit names={stats.competitionNames} label={t("landing.orbitCore")} />
        </section>

        {/* -------------------------------------------------------- Features */}
        <section id="ozellikler" className="sec container">
          <div className="sec__head" data-animate>
            <span className="eyebrow">{t("landing.featuresEyebrow")}</span>
            <h2 className="sec__title">{t("landing.featuresTitle")}</h2>
            <p>{t("landing.featuresText")}</p>
          </div>
          <div className="feat-grid">
            {t("landing.features").map(([title, text], i) => (
              <article key={title} className="feat card" data-animate style={{ "--i": i % 3 }}>
                <span className="feat__icon"><Icon name={FEATURE_ICONS[i]} /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------ Dark band */}
        <section className="band">
          <div className="container band__inner">
            <div className="band__copy" data-animate>
              <span className="eyebrow eyebrow--light">{t("landing.bandEyebrow")}</span>
              <h2>{t("landing.bandTitle")}<br /><span className="band__muted">{t("landing.bandMuted")}</span></h2>
              <p>{t("landing.bandText")}</p>
              <NextLink href={primary.href} className="btn btn--light btn--lg">{primary.label} <Icon name="arrowRight" /></NextLink>
            </div>
            <div className="band__list" data-animate style={{ "--i": 1 }}>
              {t("landing.bandItems").map((item, i) => (
                <div key={item} className="band__item spot" style={{ "--i": i }}><Icon name="checkCircle" /> {item}</div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------- Deep dives */}
        <section className="sec container">
          <div className="dive">
            <div className="dive__copy" data-animate>
              <span className="eyebrow">{t("landing.diveAnalysisEyebrow")}</span>
              <h2 className="sec__title" style={{ textAlign: "left" }}>{t("landing.diveAnalysisTitle")}</h2>
              <p className="muted">{t("landing.diveAnalysisText")}</p>
            </div>
            <ScoreHeatmap L={L} sample={sample} grid={snapshot.scoreGrid} />
          </div>
          <div className="dive dive--flip">
            <div className="dive__copy" data-animate>
              <span className="eyebrow">{t("landing.diveEloEyebrow")}</span>
              <h2 className="sec__title" style={{ textAlign: "left" }}>{t("landing.diveEloTitle")}</h2>
              <p className="muted">{t("landing.diveEloText")}</p>
            </div>
            <div className="ls-visual card" data-animate><EloRace rows={snapshot.race} asOf={fmt.date(snapshot.asOf, { day: "numeric", month: "short" })} /></div>
          </div>
        </section>

        {/* ------------------------------------------------------ How it works */}
        <section id="nasil-calisir" className="sec container">
          <div className="sec__head" data-animate>
            <span className="eyebrow">{t("landing.howEyebrow")}</span>
            <h2 className="sec__title">{t("landing.howTitle")}</h2>
          </div>
          <ol className="steps">
            {t("landing.steps").map(([title, text], i) => (
              <li key={title} className="step card" data-animate style={{ "--i": i }}>
                <div className="step__top"><span className="feat__icon"><Icon name={STEP_ICONS[i]} /></span><span className="step__num num">0{i + 1}</span></div>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* --------------------------------------------------------- Pricing */}
        <section id="paketler" className="sec container pricing-sec">
          <div className="sec__head" data-animate>
            <span className="eyebrow">{t("landing.pricingEyebrow")}</span>
            <h2 className="sec__title">{richText(t("landing.pricingTitle"), { g: (x) => <span className="gradient-text">{x}</span> })}</h2>
            <p className="sec__lead">{t("landing.pricingLead", { days: TRIAL_DAYS })}</p>
          </div>
          <div data-animate style={{ "--i": 1 }}><PricingCards mode="landing" /></div>
        </section>

        {/* -------------------------------------------------------------- FAQ */}
        <section id="sss" className="sec container faq-sec">
          <div className="sec__head" data-animate><span className="eyebrow">{t("landing.faqEyebrow")}</span><h2 className="sec__title">{t("landing.faqTitle")}</h2></div>
          <div className="faq">
            {t("landing.faqs", planVars).map(([q, a], i) => (
              <details key={q} className="card" data-animate style={{ "--i": i }} open={i === 0}>
                <summary>{q}<span aria-hidden="true" /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* -------------------------------------------------------------- CTA */}
        <section className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
          <div className="cta" data-animate>
            <HeroPitch uid="cta" />
            <span className="eyebrow eyebrow--light">{t("landing.ctaEyebrow")}</span>
            <h2>{t("landing.ctaTitle")}</h2>
            <p>{t("landing.ctaText", { days: TRIAL_DAYS })}</p>
            <div className="row row--wrap" style={{ justifyContent: "center" }}>
              <NextLink href={primary.href} className="btn btn--light btn--lg">{primary.label} <Icon name="arrowRight" /></NextLink>
              {!signedIn && <NextLink href="/login" className="btn btn--outline-light btn--lg">{t("landing.login")}</NextLink>}
            </div>
          </div>
        </section>
      </main>

      <footer className="lf">
        <div className="container">
          <div className="lf__grid">
            <div className="stack stack-sm">
              <img src="/matchlens-logo-dark.png" alt="MatchLens" width="128" height="43" style={{ width: 128, height: "auto" }} />
              <p>{t("landing.footerText")}</p>
              <LanguageSwitcher className="lf__lang" />
            </div>
            <div><h4>{t("landing.footerProduct")}</h4><ul><li><a href="#onizleme">{t("landing.footerPreview")}</a></li><li><a href="#ozellikler">{t("landing.footerFeatures")}</a></li><li><a href="#nasil-calisir">{t("landing.footerHow")}</a></li><li><a href="#paketler">{t("landing.footerPlans")}</a></li><li><a href="#sss">{t("landing.footerFaq")}</a></li></ul></div>
            <div>
              <h4>{t("landing.footerAccount")}</h4>
              <ul>
                {signedIn ? <li><NextLink href="/dashboard">{t("common.dashboard")}</NextLink></li> : <><li><NextLink href="/login">{t("landing.login")}</NextLink></li><li><NextLink href="/register">{t("landing.register")}</NextLink></li></>}
                <li><a href="https://sportscore.com/" target="_blank" rel="noopener">{t("common.poweredBy")}</a></li>
              </ul>
            </div>
          </div>
          <div className="lf__bottom"><span>© MatchLens by MTE</span><span>{t("landing.footerBottom")}</span></div>
        </div>
      </footer>
    </div>
  );
}
