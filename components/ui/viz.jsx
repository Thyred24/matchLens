"use client";

// Small, data-honest visual primitives used across the app pages. Every value is passed in by the page;
// these components only draw. Animations are CSS-driven and disabled under prefers-reduced-motion.
import { useId } from "react";
import { CountUp } from "@/components/landing/motion";
import { useI18n } from "@/components/i18n";

const pct = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/** Circular gauge (0–1). Shows the value as a percentage with a count-up. */
export function Ring({ value, size = 148, stroke = 12, label, sub, tone = "brand", decimals = 1, children }) {
  const id = useId().replace(/:/g, "");
  const { locale } = useI18n();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const has = Number.isFinite(value);
  const v = has ? pct(value) : 0;
  const stops = tone === "amber" ? ["#f6c25b", "#d98a0b"] : tone === "blue" ? ["#6e8ef7", "#3561f2"] : tone === "light" ? ["#9ff0dd", "#7fb0ff"] : ["#0fa37f", "#3561f2"];
  return (
    <div className={`ring ring--${tone}`} style={{ width: size, height: size, "--ring-size": (size / 150).toFixed(2) }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id={`rg-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={stops[0]} />
            <stop offset="1" stopColor={stops[1]} />
          </linearGradient>
        </defs>
        <circle className="ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle
          className="ring__value"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          stroke={`url(#rg-${id})`}
          strokeLinecap="round"
          strokeDasharray={c}
          style={{ "--c": c, "--off": c * (1 - v) }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring__center">
        {children || (
          <>
            <strong className="ring__value-text">{has ? <CountUp value={v * 100} decimals={decimals} {...(locale === "tr" ? { prefix: "%" } : { suffix: "%" })} duration={1400} /> : "—"}</strong>
            {label && <span className="ring__label">{label}</span>}
            {sub && <span className="ring__sub">{sub}</span>}
          </>
        )}
      </div>
    </div>
  );
}

/** 1X2 split bar: home / draw / away probabilities as one segmented bar with labels. */
export function ProbSplit({ probs, home, away, compact = false, dark = false }) {
  const { t, fmt } = useI18n();
  if (!probs) return null;
  const values = [probs.MS1, probs.Beraberlik, probs.MS2].map((v) => (Number.isFinite(v) ? v : 0));
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const labels = [home || t("common.home_side"), t("common.draw"), away || t("common.away_side")];
  const short = ["1", "X", "2"];
  const best = values.indexOf(Math.max(...values));
  return (
    <div className={`split ${compact ? "split--compact" : ""} ${dark ? "split--dark" : ""}`}>
      <div className="split__bar" role="img" aria-label={labels.map((l, i) => `${l} ${fmt.percent0(values[i])}`).join(", ")}>
        {values.map((v, i) => (
          <span key={i} className={`split__seg split__seg--${i}`} style={{ flexGrow: Math.max(v / total, 0.02), "--i": i }}>
            {!compact && v >= 0.12 && <em>{fmt.percent0(v)}</em>}
          </span>
        ))}
      </div>
      <div className="split__legend">
        {values.map((v, i) => (
          <span key={i} className={i === best ? "is-best" : undefined}>
            <i className={`split__key split__key--${i}`} aria-hidden="true">{short[i]}</i>
            {!compact && <b className="truncate">{labels[i]}</b>}
            <strong>{fmt.percent0(v)}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars for the most likely exact scores (from a score grid). */
export function ScoreBars({ grid, limit = 5 }) {
  const { fmt } = useI18n();
  if (!grid?.top?.length) return null;
  const rows = grid.top.slice(0, limit);
  const max = rows[0].p || 1;
  return (
    <ol className="score-bars">
      {rows.map((c, i) => (
        <li key={`${c.x}-${c.y}`} style={{ "--i": i }}>
          <span className="score-bars__score">{c.x}–{c.y}</span>
          <span className="score-bars__track"><span style={{ "--w": `${(c.p / max) * 100}%` }} /></span>
          <span className="score-bars__p">{fmt.percent(c.p)}</span>
        </li>
      ))}
    </ol>
  );
}

/** 6×6 heatmap of score probabilities. Rows = home goals, columns = away goals. */
export function ScoreHeatmap({ grid, home, away }) {
  const { t, fmt } = useI18n();
  if (!grid) return null;
  const n = grid.size;
  const top = grid.top[0];
  return (
    <div className="hm">
      <div className="hm__axis hm__axis--x"><span>{t("ui.goalsAxis", { team: away })}</span></div>
      <div className="hm__body">
        <div className="hm__axis hm__axis--y"><span>{t("ui.goalsAxis", { team: home })}</span></div>
        <div className="hm__grid" style={{ gridTemplateColumns: `22px repeat(${n}, minmax(0, 1fr))` }} role="table" aria-label={t("ui.heatmapLabel")}>
          <span />
          {Array.from({ length: n }, (_, y) => <span key={`h${y}`} className="hm__head">{y}</span>)}
          {Array.from({ length: n }, (_, x) => (
            <div key={`r${x}`} role="row" style={{ display: "contents" }}>
              <span className="hm__head">{x}</span>
              {Array.from({ length: n }, (_, y) => {
                const cell = grid.cells.find((c) => c.x === x && c.y === y);
                const p = cell?.p || 0;
                const strength = Math.pow(p / grid.max, 0.75);
                const isTop = top && top.x === x && top.y === y;
                return (
                  <span key={`c${x}${y}`} role="cell" className={`hm__cell${isTop ? " is-top" : strength > 0.62 ? " is-strong" : ""}`} style={{ "--a": strength.toFixed(3), "--d": `${(x + y) * 30}ms` }} title={`${x}–${y}: ${fmt.percent(p)}`}>
                    {p >= 0.02 ? fmt.number(p * 100, { maximumFractionDigits: p >= 0.1 ? 0 : 1, minimumFractionDigits: p >= 0.1 ? 0 : 1 }) : ""}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Mirrored comparison row: two values, bars grow outward from the centre. */
export function CompareRow({ label, home, away, format = (v) => v, higherIsBetter = true }) {
  const h = Number(home), a = Number(away);
  const valid = Number.isFinite(h) && Number.isFinite(a);
  const max = valid ? Math.max(Math.abs(h), Math.abs(a)) || 1 : 1;
  const better = !valid || h === a ? 0 : (h > a) === higherIsBetter ? -1 : 1;
  return (
    <div className="cmp">
      <strong className={better === -1 ? "is-better" : undefined}>{Number.isFinite(h) ? format(h) : "—"}</strong>
      <div className="cmp__bars">
        <span className="cmp__bar cmp__bar--home"><i style={{ "--w": `${valid ? (Math.abs(h) / max) * 100 : 0}%` }} /></span>
        <span className="cmp__label">{label}</span>
        <span className="cmp__bar cmp__bar--away"><i style={{ "--w": `${valid ? (Math.abs(a) / max) * 100 : 0}%` }} /></span>
      </div>
      <strong className={better === 1 ? "is-better" : undefined}>{Number.isFinite(a) ? format(a) : "—"}</strong>
    </div>
  );
}

/** Row of hit/miss squares (true/false/null). */
export function HitStrip({ items, label }) {
  const { t } = useI18n();
  if (!items?.length) return null;
  const hits = items.filter((i) => i.hit === true).length;
  return (
    <div className="hit-strip" role="img" aria-label={t("ui.hitStrip", { label: label || t("ui.recentPicks"), n: items.length, hits })}>
      {items.map((item, i) => (
        <span key={i} className={`hit-strip__cell ${item.hit === true ? "is-hit" : item.hit === false ? "is-miss" : "is-na"}`} style={{ "--i": i }} title={item.title || ""} />
      ))}
    </div>
  );
}
