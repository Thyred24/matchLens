"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TeamCrest } from "@/components/team-crest";
import { useI18n } from "@/components/i18n";

const prefersReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Adds `in-view` to every [data-animate] element once it scrolls into view (CSS does the animation). */
export function RevealObserver() {
  useEffect(() => {
    const nodes = [...document.querySelectorAll("[data-animate]")];
    if (prefersReduced() || !("IntersectionObserver" in window)) { nodes.forEach((n) => n.classList.add("in-view")); return undefined; }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add("in-view"); io.unobserve(entry.target); }
    }, { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);
  return null;
}

function useInView(ref, threshold = 0.4) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    if (prefersReduced() || !("IntersectionObserver" in window)) { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(node);
    return () => io.disconnect();
  }, [ref, threshold]);
  return seen;
}

/** Counts from 0 to `value` when visible. Server markup already contains the final value. */
export function CountUp({ value, decimals = 0, prefix = "", suffix = "", duration = 1600, delay = 0, className }) {
  const ref = useRef(null);
  const seen = useInView(ref, 0.3);
  const { fmt } = useI18n();
  const format = (n) => `${prefix}${new Intl.NumberFormat(fmt.tag, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)}${suffix}`;
  const [text, setText] = useState(format(value));
  const played = useRef(false);
  const shown = useRef(null);
  useEffect(() => {
    // Animate once; later value changes (e.g. a background data refresh) update the number directly.
    if (!seen || prefersReduced() || played.current) { setText(format(value)); return undefined; }
    // If new data arrives mid-animation, continue from the number currently shown instead of restarting at 0.
    const from = shown.current ?? 0;
    let raf = 0; const startAt = performance.now() + (shown.current == null ? delay : 0);
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - startAt) / duration));
      const eased = 1 - (1 - p) ** 4;
      const n = from + (value - from) * eased;
      shown.current = n;
      setText(format(n));
      if (p < 1) raf = requestAnimationFrame(tick); else played.current = true;
    };
    if (shown.current == null) { shown.current = 0; setText(format(0)); }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, value, fmt.tag]);
  return <span ref={ref} className={className}>{text}</span>;
}

/**
 * Elo race: rows start in their baseline (27 Ekim) order with baseline ratings, then glide to the
 * current order using FLIP. Purely visual; the numbers come from the landing snapshot.
 */
export function EloRace({ rows, asOf }) {
  const ref = useRef(null);
  const seen = useInView(ref, 0.35);
  const { t } = useI18n();
  const [phase, setPhase] = useState("baseline");
  const rowRefs = useRef(new Map());
  const positions = useRef(new Map());
  const changed = rows.some((r) => r.baselineRank !== r.rank || Math.round(r.baseline) !== Math.round(r.elo));
  const ordered = phase === "baseline" ? [...rows].sort((a, b) => a.baselineRank - b.baselineRank) : rows;
  const max = Math.max(...rows.map((r) => Math.max(r.elo, r.baseline)));
  const min = Math.min(...rows.map((r) => Math.min(r.elo, r.baseline))) - 60;

  useEffect(() => {
    if (!seen) return undefined;
    if (prefersReduced()) { setPhase("current"); return undefined; }
    const id = setTimeout(() => setPhase("current"), 700);
    return () => clearTimeout(id);
  }, [seen]);

  const capture = () => { for (const [key, node] of rowRefs.current) if (node) positions.current.set(key, node.getBoundingClientRect().top); };
  useLayoutEffect(() => {
    for (const [key, node] of rowRefs.current) {
      if (!node) continue;
      const before = positions.current.get(key);
      if (before == null) continue;
      const delta = before - node.getBoundingClientRect().top;
      if (!delta) continue;
      node.animate([{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }], { duration: 900, easing: "cubic-bezier(.22,1,.36,1)" });
    }
  }, [phase]);

  const replay = () => {
    capture(); setPhase("baseline");
    setTimeout(() => { capture(); setPhase("current"); }, 900);
  };
  useLayoutEffect(capture);

  return (
    <div ref={ref} className="race">
      <div className="race__head">
        <span className="eyebrow eyebrow--plain">{phase === "baseline" ? t("landing.raceStart", { date: asOf }) : t("landing.raceCurrent")}</span>
        {changed && <button type="button" className="btn btn--sm btn--ghost" onClick={replay}>{t("landing.raceReplay")}</button>}
      </div>
      <ol className="race__list">
        {ordered.map((row, index) => {
          const elo = phase === "baseline" ? row.baseline : row.elo;
          const delta = Math.round(row.elo - row.baseline);
          return (
            <li key={row.team} ref={(node) => rowRefs.current.set(row.team, node)} className="race__row">
              <span className={`rank-badge ${index < 3 ? `rank-badge--${index + 1}` : ""}`}>{index + 1}</span>
              <TeamCrest name={row.team} size={30} appearance="tile" />
              <div className="race__main">
                <div className="race__label"><strong className="truncate">{row.team}</strong><span className="num">{Math.round(elo)}</span></div>
                <div className="race__track"><span style={{ width: `${((elo - min) / (max - min)) * 100}%` }} /></div>
              </div>
              <span className={`race__delta ${phase === "current" && delta ? (delta > 0 ? "is-up" : "is-down") : ""}`}>{phase === "current" && delta ? `${delta > 0 ? "+" : ""}${delta}` : ""}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
