"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState, Stat } from "@/components/ui";
import { adminSend, useAdminFetch } from "./shared";
import { useI18n } from "@/components/i18n";

const ISSUE_FILTERS = [["all", "issueAll"], ["missing_score", "issueMissing"], ["duplicate", "issueDuplicate"], ["late_result", "issueLate"], ["interrupted", "issueInterrupted"]];

export function AdminData() {
  const sync = useAdminFetch("/api/admin/sync");
  const quality = useAdminFetch("/api/admin/data-quality");
  const [filter, setFilter] = useState("all");
  const [run, setRun] = useState({ busy: false, tone: "", text: "" });
  const { t, fmt, rich, message } = useI18n();
  const code = { code: (x) => <span className="code">{x}</span> };
  const syncNow = async () => {
    setRun({ busy: true, tone: "", text: "" });
    try {
      const r = await adminSend("/api/admin/football-sync", "POST", {});
      setRun({ busy: false, tone: r.failed ? "warning" : "success", text: t("admin.syncRun", { from: r.from, to: r.to, n: r.matches, r: r.results, failed: r.failed ? t("admin.syncRunFailed", { failed: r.failed, requests: r.requests }) : "", partial: r.stoppedEarly ? t("admin.syncPartial") : "" }) });
      sync.reload(); quality.reload();
    } catch (error) { setRun({ busy: false, tone: "danger", text: error.message }); }
  };
  const s = sync.data, q = quality.data;
  const issues = q?.issues?.filter((issue) => filter === "all" || issue.type === filter) || [];

  return (
    <div className="stack stack-lg">
      <section className="card card--pad reveal" aria-labelledby="sync-history-title">
        <div className="card-head">
          <div><span className="eyebrow">{t("admin.syncEyebrow")}</span><h2 id="sync-history-title" className="h2">{t("admin.syncTitle")}</h2><p>{s?.source === "supabase" ? t("admin.syncCloud") : rich("admin.syncLocal", code)}</p></div>
          <div className="row" style={{ "--gap": "8px" }}>
            <button type="button" className="btn btn--sm" onClick={() => { sync.reload(); quality.reload(); }} disabled={sync.loading}><Icon name="refresh" /> {t("common.refresh")}</button>
            <button type="button" className="btn btn--primary btn--sm" onClick={syncNow} disabled={run.busy}>{run.busy ? <><span className="spinner" /> {t("admin.syncing")}</> : <><Icon name="download" /> {t("admin.syncNow")}</>}</button>
          </div>
        </div>
        {run.text && <div style={{ marginBottom: 12 }}><Alert tone={run.tone}>{run.text}</Alert></div>}
        {!s ? (sync.error ? <Alert tone="danger">{sync.error}</Alert> : <div className="skeleton skeleton--block" />) : !s.available ? (
          <EmptyState icon="database" title={t("admin.noSyncDb")}>{message(s.reason)}</EmptyState>
        ) : (
          <div className="stack">
            {s.lastRun && (
              <Alert tone={s.lastRun.error ? "danger" : "success"} title={s.lastRun.error ? t("admin.lastRunFailed") : t("admin.lastRunOk")}>
                {s.lastRun.error ? `${message(s.lastRun.error)} · ` : ""}{fmt.dateTime(s.lastRun.completed_at || s.lastRun.started_at)} ({fmt.relative(s.lastRun.completed_at || s.lastRun.started_at)})
                {s.lastRun.error && s.lastSuccessfulRun ? t("admin.lastSuccess", { date: fmt.dateTime(s.lastSuccessfulRun.completed_at) }) : ""}
              </Alert>
            )}
            <div className="grid-4" style={{ "--gap": "10px" }}>
              <div className="card card--flat"><Stat label={t("admin.storedMatches")} value={s.totals.total} hint={s.totals.firstDate ? `${s.totals.firstDate} → ${s.totals.lastDate}` : undefined} /></div>
              <div className="card card--flat"><Stat tone="green" label={t("admin.finished")} value={s.totals.finished} /></div>
              <div className="card card--flat"><Stat tone="blue" label={t("admin.scheduled")} value={s.totals.scheduled} /></div>
              <div className="card card--flat"><Stat label={t("admin.lastUpdate")} value={<span style={{ fontSize: "1.05rem" }}>{fmt.relative(s.totals.lastUpdated)}</span>} hint={fmt.dateTime(s.totals.lastUpdated)} /></div>
            </div>
            <div className="grid-2" style={{ "--gap": "16px", alignItems: "start" }}>
              <div>
                <h3 className="h3" style={{ marginBottom: 10 }}>{t("admin.byCompetition")}</h3>
                <div className="table-wrap"><table className="table table--compact">
                  <thead><tr><th>{t("admin.competition")}</th><th className="num">{t("admin.matches")}</th><th className="num">{t("admin.results")}</th><th>{t("admin.lastUpdate")}</th></tr></thead>
                  <tbody>{s.competitions.map((c) => <tr key={c.competition}><td className="strong" style={{ fontWeight: 600 }}>{c.competition}</td><td className="num">{c.total}</td><td className="num">{c.finished}</td><td className="xs">{fmt.relative(c.last_updated)}</td></tr>)}</tbody>
                </table></div>
              </div>
              <div>
                <h3 className="h3" style={{ marginBottom: 10 }}>{t("admin.recentRuns")}</h3>
                <div className="table-wrap"><table className="table table--compact">
                  <thead><tr><th>{t("admin.time")}</th><th>{t("admin.status")}</th><th className="num">{t("admin.matches")}</th><th className="num">{t("admin.results")}</th></tr></thead>
                  <tbody>{s.runs.map((run) => (
                    <tr key={run.id}>
                      <td className="xs" title={run.season_list ? t("admin.season", { list: run.season_list }) : undefined}>{fmt.dateTime(run.started_at)}</td>
                      <td>{run.error ? <span className="badge badge--danger" title={message(run.error)}>{t("admin.error")}</span> : <span className="badge badge--success">{t("admin.success")}</span>}</td>
                      <td className="num">{run.fixture_count}</td>
                      <td className="num">{run.result_count}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="card card--pad reveal" style={{ "--i": 1 }} aria-labelledby="quality-title">
        <div className="card-head">
          <div><span className="eyebrow">{t("admin.qualityEyebrow")}</span><h2 id="quality-title" className="h2">{t("admin.qualityTitle")}</h2><p>{t("admin.qualityText")}</p></div>
        </div>
        {!q ? (quality.error ? <Alert tone="danger">{quality.error}</Alert> : <div className="skeleton skeleton--block" />) : !q.available ? (
          <EmptyState icon="search" title={t("admin.noQualityData")}>{message(q.reason)}</EmptyState>
        ) : (
          <div className="stack">
            <div className="grid-4" style={{ "--gap": "10px" }}>
              <div className="card card--flat"><Stat tone={q.counts.missingScore ? "red" : "green"} label={t("admin.issueMissing")} value={q.counts.missingScore} /></div>
              <div className="card card--flat"><Stat tone={q.counts.duplicate ? "red" : "green"} label={t("admin.possibleDuplicate")} value={q.counts.duplicate} /></div>
              <div className="card card--flat"><Stat tone={q.counts.late ? "amber" : "green"} label={t("admin.issueLate")} value={q.counts.late} /></div>
              <div className="card card--flat"><Stat tone={q.counts.unknownTeam ? "amber" : "green"} label={t("admin.unknownTeam")} value={q.counts.unknownTeam} /></div>
            </div>
            <p className="subtle xs">{t("admin.checkedN", { n: q.checked, date: q.asOf })}{q.truncated ? t("admin.first300") : ""}</p>

            <div className="grid-2" style={{ "--gap": "16px", alignItems: "start" }}>
              <div>
                <div className="row row--between row--wrap" style={{ marginBottom: 10 }}>
                  <h3 className="h3">{t("admin.findings")}</h3>
                  <div className="select-wrap" style={{ width: 200 }}><select className="select" aria-label={t("admin.findingType")} value={filter} onChange={(e) => setFilter(e.target.value)}>{ISSUE_FILTERS.map(([v, l]) => <option key={v} value={v}>{t(`admin.${l}`)}</option>)}</select></div>
                </div>
                {issues.length ? (
                  <div className="inset" style={{ maxHeight: 520, overflowY: "auto" }}>
                    {issues.map((issue, index) => (
                      <div key={`${issue.type}-${issue.matchId}-${index}`} className="issue">
                        <span className={`issue__dot issue__dot--${issue.severity}`} aria-hidden="true" />
                        <div style={{ minWidth: 0 }}>
                          <strong>{message(issue.title)}</strong> <span className="subtle xs">· {issue.competition}</span>
                          <p>{issue.home} – {issue.away} · {fmt.dateTime(issue.kickoff)}</p>
                          <p>{message(issue.detail)}</p>
                        </div>
                        <span className="code" title={t("admin.matchId")}>{String(issue.matchId).replace("sportscore-", "")}</span>
                      </div>
                    ))}
                  </div>
                ) : <EmptyState icon="checkCircle" title={t("admin.noFindings")}>{t("admin.noFindingsText")}</EmptyState>}
              </div>
              <div>
                <h3 className="h3" style={{ marginBottom: 10 }}>{t("admin.unmatchedTitle")}</h3>
                {q.unknownTeams.length ? (
                  <div className="table-wrap"><table className="table table--compact">
                    <thead><tr><th>{t("admin.providerName")}</th><th className="num">{t("admin.matches")}</th><th>{t("admin.example")}</th></tr></thead>
                    <tbody>{q.unknownTeams.map((team) => (
                      <tr key={team.name}><td className="strong" style={{ fontWeight: 600 }}>{team.name}</td><td className="num">{team.count}</td><td className="xs">{team.example.competition} · {String(team.example.kickoff).slice(0, 10)}</td></tr>
                    ))}</tbody>
                  </table></div>
                ) : <EmptyState icon="checkCircle" title={t("admin.allMatched")}>{t("admin.allMatchedText")}</EmptyState>}
                <p className="subtle xs" style={{ marginTop: 10 }}>{rich("admin.unmatchedNote", code)}</p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
