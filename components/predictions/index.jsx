"use client";

import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PageHead, EmptyState, SectionHead, ProbBar, TablePager } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { TeamCrest } from "@/components/team-crest";
import { PremiumGate, useMembership } from "@/components/membership";
import { PickStatus } from "@/components/analysis/picks-panel";
import { MIN_RATED_PICKS } from "@/lib/plans.mjs";
import { downloadCsv } from "@/lib/csv";
import { useI18n } from "@/components/i18n";

const KIND = { main: "predictions.kindMain", risk: "predictions.kindRisk", own: "predictions.kindOwn" };
const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("tr").replace(/ı/g, "i");

function SummaryCard({ title, tone, s }) {
  const { t, fmt } = useI18n();
  return (
    <div className={`sum-card sum-card--${tone}`}>
      <span className="sum-card__title">{title}</span>
      <div className="sum-card__main">
        <strong className={s && !s.enough ? "is-dim" : undefined} title={s && !s.enough ? t("predictions.fewData") : undefined}>{s?.settled ? fmt.percent(s.rate) : "—"}</strong>
        <span>{t("predictions.correctOf", { won: s?.won ?? 0, settled: s?.settled ?? 0 })}</span>
      </div>
      {s?.settled ? <ProbBar value={s.rate} /> : null}
      <div className="sum-card__foot">
        <span><Icon name="clock" /> {t("predictions.pendingN", { n: s?.pending ?? 0 })}</span>
        {s?.voided ? <span>{t("predictions.voidN", { n: s.voided })}</span> : null}
      </div>
      {s && !s.enough && <p className="sum-card__warn">{t("predictions.notEnough", { settled: s.settled, min: MIN_RATED_PICKS })}</p>}
    </div>
  );
}

export default function PredictionsPage() {
  const ms = useMembership();
  const { t, fmt, market, message } = useI18n();
  const [data, setData] = useState(null);
  const [community, setCommunity] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("matchlens");
  const [q, setQ] = useState("");
  const [league, setLeague] = useState("all");
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [tab, q, league, kind, status, from, to]);

  useEffect(() => {
    if (!ms.isPremium) return;
    let active = true;
    (async () => {
      const [mine, pool] = await Promise.all([
        fetch("/api/picks", { cache: "no-store" }).catch(() => null),
        fetch("/api/picks/community", { cache: "no-store" }).catch(() => null),
      ]);
      if (!active) return;
      if (mine?.ok) setData(await mine.json()); else { const err = (await mine?.json().catch(() => ({})))?.error; setError(err ? message(err) : t("predictions.loadFailed")); }
      if (pool?.ok) setCommunity(await pool.json());
    })();
    return () => { active = false; };
  }, [ms.isPremium]);

  const picks = data?.picks || [];
  const leagues = useMemo(() => [...new Set(picks.map((p) => p.competition).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [picks]);
  const scoped = picks.filter((p) => (tab === "own" ? p.kind === "own" : p.kind !== "own"));
  const visible = scoped.filter((p) =>
    (league === "all" || p.competition === league) && (kind === "all" || p.kind === kind) && (status === "all" || p.status === status) &&
    (!from || p.matchDate >= from) && (!to || p.matchDate <= to) && (!q || fold(`${p.home} ${p.away} ${p.label} ${market(p.label, p)}`).includes(fold(q))));

  if (!ms.isPremium) {
    return (
      <div className="stack stack-lg">
        <PageHead eyebrow="Premium" title={t("predictions.personal")} accent={t("predictions.accent")} description={t("predictions.lockedDesc")} />
        <PremiumGate title={t("predictions.gateTitle")}>{t("predictions.gateText")}</PremiumGate>
      </div>
    );
  }

  const exportCsv = () => downloadCsv(`matchlens-tahminlerim-${new Date().toISOString().slice(0, 10)}.csv`, [
    t("predictions.csvHead"),
    ...visible.map((p) => [p.matchDate, p.competition, p.home, p.away, t(KIND[p.kind]), market(p.label, p), p.score || "", t(`picks.${p.status in { won: 1, lost: 1, pending: 1, void: 1 } ? p.status : "pending"}`), p.createdAt, p.note || ""]),
  ]);
  const s = data?.summary;

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow={t("predictions.eyebrow")}
        title={t("predictions.personal")}
        accent={t("predictions.accent")}
        description={t("predictions.description")}
        loading={!data && !error}
        stats={data ? [
          { label: t("predictions.statTotal"), value: picks.length, icon: "bookmark" },
          { label: t("predictions.statMatchLens"), value: picks.filter((p) => p.kind !== "own").length, icon: "target", tone: "brand" },
          { label: t("predictions.statOwn"), value: picks.filter((p) => p.kind === "own").length, icon: "edit" },
          { label: t("predictions.statPending"), value: picks.filter((p) => p.status === "pending").length, icon: "clock", tone: "amber" },
        ] : null}
      />
      {error && <div className="card card--pad"><EmptyState icon="alert" title={t("predictions.loadFailed")}>{error}</EmptyState></div>}

      <div className="tabs tabs--lg" role="tablist" aria-label={t("predictions.sections")}>
        <button type="button" role="tab" aria-selected={tab === "matchlens"} onClick={() => { setTab("matchlens"); setKind("all"); }}><Icon name="target" /> {t("predictions.tabMatchLens")}</button>
        <button type="button" role="tab" aria-selected={tab === "own"} onClick={() => { setTab("own"); setKind("all"); }}><Icon name="edit" /> {t("predictions.tabOwn")}</button>
        <button type="button" role="tab" aria-selected={tab === "community"} onClick={() => setTab("community")}><Icon name="users" /> {t("predictions.tabCommunity")}</button>
      </div>

      {tab === "community" ? (
        <section className="card card--pad-lg reveal" aria-labelledby="community-title">
          <SectionHead eyebrow={t("predictions.poolEyebrow")} title={t("predictions.tabCommunity")} id="community-title" description={t("predictions.poolDesc")} />
          {!community ? <div className="skeleton" style={{ height: 180, borderRadius: "var(--r-lg)" }} /> : (
            <div className="stack">
              <div className="grid-3" style={{ "--gap": "12px" }}>
                <SummaryCard title={t("predictions.allCommunity", { n: community.contributors })} tone="community" s={community.summary} />
                <div className="sum-card sum-card--plain"><span className="sum-card__title">{t("predictions.byLeague")}</span>{community.byLeague.length ? community.byLeague.slice(0, 6).map((l) => <div key={l.name} className="mini-row"><span className="truncate">{l.name}</span><b>{l.settled ? fmt.percent0(l.rate) : "—"}</b><em>{l.won}/{l.settled}</em></div>) : <p className="subtle xs">{t("predictions.noRecordsYet")}</p>}</div>
                <div className="sum-card sum-card--plain"><span className="sum-card__title">{t("predictions.byType")}</span>{community.byFamily.length ? community.byFamily.map((l) => <div key={l.name} className="mini-row"><span className="truncate">{market(l.name)}</span><b>{l.settled ? fmt.percent0(l.rate) : "—"}</b><em>{l.won}/{l.settled}</em></div>) : <p className="subtle xs">{t("predictions.noRecordsYet")}</p>}</div>
              </div>
              <p className="subtle xs">{t("predictions.poolNote")}</p>
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="grid-2" style={{ "--gap": "14px" }}>
            {tab === "matchlens" ? (
              <>
                <SummaryCard title={t("predictions.kindMain")} tone="main" s={s?.main} />
                <SummaryCard title={t("predictions.kindRisk")} tone="risk" s={s?.risk} />
              </>
            ) : (
              <>
                <SummaryCard title={t("predictions.ownSummary")} tone="own" s={s?.own} />
                <div className="sum-card sum-card--plain">
                  <span className="sum-card__title">{t("predictions.howCalc")}</span>
                  <p className="small muted">{t("predictions.howCalcText")}</p>
                </div>
              </>
            )}
          </div>
          {tab === "matchlens" && <p className="subtle xs">{t("predictions.separate")}</p>}

          <div className="toolbar">
            <div className="field field--grow"><label htmlFor="pk-q">{t("predictions.searchMatch")}</label><div className="input-icon"><Icon name="search" /><input id="pk-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("predictions.searchPlaceholder")} /></div></div>
            <div className="field"><label htmlFor="pk-league">{t("predictions.league")}</label><div className="select-wrap"><select id="pk-league" className="select" value={league} onChange={(e) => setLeague(e.target.value)}><option value="all">{t("predictions.allLeagues")}</option>{leagues.map((l) => <option key={l}>{l}</option>)}</select></div></div>
            {tab === "matchlens" && <div className="field"><label htmlFor="pk-kind">{t("predictions.type")}</label><div className="select-wrap"><select id="pk-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">{t("predictions.mainPlusRisk")}</option><option value="main">{t("predictions.kindMain")}</option><option value="risk">{t("predictions.kindRisk")}</option></select></div></div>}
            <div className="field"><label htmlFor="pk-status">{t("predictions.status")}</label><div className="select-wrap"><select id="pk-status" className="select" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">{t("common.all")}</option><option value="won">{t("picks.won")}</option><option value="lost">{t("picks.lost")}</option><option value="pending">{t("picks.pending")}</option><option value="void">{t("performance.notScored")}</option></select></div></div>
            <div className="field"><label htmlFor="pk-from">{t("predictions.from")}</label><input id="pk-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="field"><label htmlFor="pk-to">{t("predictions.to")}</label><input id="pk-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            <div className="toolbar__end"><button type="button" className="btn" onClick={exportCsv} disabled={!visible.length}><Icon name="download" /> CSV</button></div>
          </div>

          <section className="card card--pad" aria-label={t("predictions.records")}>
            {!data ? <div className="skeleton" style={{ height: 220, borderRadius: "var(--r-lg)" }} /> : visible.length ? (
              <div className="table-wrap">
                <table className="table" style={{ minWidth: 860 }}>
                  <thead><tr><th>{t("predictions.thMatch")}</th><th>{t("predictions.thType")}</th><th>{t("predictions.thPick")}</th><th>{t("predictions.thResult")}</th><th>{t("predictions.thStatus")}</th><th>{t("predictions.thSaved")}</th></tr></thead>
                  <tbody>
                    {visible.slice((page - 1) * 10, page * 10).map((p) => (
                      <tr key={p.id}>
                        <td>
                          <NextLink href={`/analysis?id=${encodeURIComponent(p.matchId)}`} className="match-cell"><TeamCrest name={p.home} size={24} appearance="tile" /><span>{p.home}</span><em>vs</em><TeamCrest name={p.away} size={24} appearance="tile" /><span>{p.away}</span></NextLink>
                          <div className="subtle xs" style={{ marginTop: 4 }}>{p.matchDate ? fmt.date(p.matchDate, { day: "numeric", month: "short", year: "numeric" }) : "—"} · {p.competition || "—"}</div>
                        </td>
                        <td><span className={`mypick__kind mypick__kind--${p.kind}`}>{t(KIND[p.kind])}</span></td>
                        <td><div className="pick-cell"><b>{market(p.label, p)}</b>{p.modelP != null && <span>{t("predictions.modelProb", { pct: fmt.percent0(p.modelP) })}</span>}{p.note && <span className="note-line"><Icon name="message" /> {p.note}</span>}</div></td>
                        <td className="num">{p.score || "—"}</td>
                        <td><PickStatus status={p.status} /></td>
                        <td className="subtle xs">{fmt.dateTime(p.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <TablePager page={page} pageSize={10} total={visible.length} onPage={setPage} label={t("predictions.recordsLower")} />
              </div>
            ) : (
              <EmptyState icon="bookmark" title={scoped.length ? t("predictions.noFilterMatch") : t("predictions.noneYet")} actions={<NextLink href="/matches" className="btn btn--primary btn--sm">{t("predictions.goMatches")}</NextLink>}>
                {scoped.length ? t("predictions.tryFilters") : tab === "own" ? t("predictions.ownHint") : t("predictions.mlHint")}
              </EmptyState>
            )}
          </section>
        </>
      )}
    </div>
  );
}
