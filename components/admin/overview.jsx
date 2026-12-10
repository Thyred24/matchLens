"use client";

import NextLink from "next/link";
import { useState } from "react";
import { useFootballStore } from "@/components/store";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { CountUp } from "@/components/landing/motion";
import { ExportButtons, adminSend, useAdminFetch } from "./shared";
import { useI18n } from "@/components/i18n";

function Health({ label, ok, okText, offText, hint }) {
  return (
    <div className="health-item">
      <div className="stack" style={{ "--gap": "2px" }}><span className="strong" style={{ color: "var(--text)" }}>{label}</span>{hint && <span className="subtle xs">{hint}</span>}</div>
      <span className={`badge badge--dot ${ok ? "badge--success" : "badge--neutral"}`}>{ok ? okText : offText}</span>
    </div>
  );
}

function NotificationRun({ mailReady }) {
  const [state, setState] = useState({ busy: false, text: "" });
  const { t, rich } = useI18n();
  const run = async () => {
    setState({ busy: true, text: "" });
    try {
      const r = await adminSend("/api/admin/notifications", "POST");
      setState({ busy: false, text: t("admin.notifyResult", { matches: r.matches, users: r.users, sent: r.sent, skipped: r.skipped ? t("admin.notifySkipped", { n: r.skipped }) : "", failed: r.failed ? t("admin.notifyFailed", { n: r.failed }) : "" }) });
    } catch (error) { setState({ busy: false, text: error.message }); }
  };
  return (
    <div className="health-item">
      <div className="stack" style={{ "--gap": "2px" }}><span className="strong" style={{ color: "var(--text)" }}>{t("admin.matchDayMails")}</span><span className="subtle xs">{state.text || (mailReady ? t("admin.mailReadyHint") : t("admin.mailMissing"))}</span></div>
      <button type="button" className="btn btn--sm" disabled={!mailReady || state.busy} onClick={run}>{state.busy ? <><span className="spinner" /> {t("common.sending")}</> : <><Icon name="bell" /> {t("admin.sendNow")}</>}</button>
    </div>
  );
}

export function AdminOverview() {
  const { data, error, loading, reload } = useAdminFetch("/api/admin/stats");
  const { cloudEnabled, cloudStatus, fixtures, results, forecasts, hydrated } = useFootballStore();
  const { t, fmt, rich, message } = useI18n();
  if (loading && !data) return <div className="grid-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: "var(--r-lg)" }} />)}</div>;
  if (error && !data) return <Alert tone="danger" title={t("admin.statsFailed")}>{message(error)} <button type="button" className="link" style={{ background: "none", border: 0, cursor: "pointer" }} onClick={reload}>{t("common.retry")}</button></Alert>;
  const { users, feedback, sync, environment } = data;
  const maxWeek = Math.max(1, ...users.weeks.map((w) => w.count));
  const lastRun = sync?.lastRun;
  return (
    <div className="stack stack-lg">
      <div className="kpi-strip reveal">
        {[
          { label: t("admin.kpiUsers"), value: users.total, icon: "users", hint: t("admin.kpiUsersHint", { admins: users.admins, disabled: users.disabled }) },
          { label: "Premium", value: users.premium ?? 0, icon: "sparkles", tone: "brand", hint: t("admin.kpiPremiumHint", { trial: users.trial ?? 0, free: users.free ?? 0 }) },
          { label: t("admin.kpiActive"), value: users.active7, icon: "activity", tone: "brand", hint: t("admin.kpiActiveHint", { n: users.active30 }) },
          { label: t("admin.kpiNew"), value: users.new7, icon: "trendUp", tone: "green", hint: t("admin.kpiNewHint", { n: users.new30 }) },
          { label: t("admin.kpiOpen"), value: feedback.openFeedback + feedback.openErrors + feedback.openResets + (feedback.openPlanRequests || 0), icon: "message", tone: feedback.openErrors || feedback.openPlanRequests ? "amber" : undefined, hint: t("admin.kpiOpenHint", { plans: feedback.openPlanRequests || 0, feedback: feedback.openFeedback, errors: feedback.openErrors, resets: feedback.openResets }) },
        ].map((s, i) => (
          <div key={s.label} className={`kpi ${s.tone ? `kpi--${s.tone}` : ""}`}>
            <span className="kpi__label"><Icon name={s.icon} />{s.label}</span>
            <strong className="kpi__value"><CountUp value={s.value} duration={1100} delay={i * 80} /></strong>
            <span className="kpi__hint">{s.hint}</span>
          </div>
        ))}
      </div>

      <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
        <section className="card card--pad reveal" style={{ "--i": 2 }} aria-labelledby="weeks-title">
          <div className="card-head">
            <div><span className="eyebrow">{t("admin.trendEyebrow")}</span><h2 id="weeks-title" className="h2">{t("admin.trendTitle")}</h2><p>{t("admin.trendText")}</p></div>
            <NextLink href="/admin/users" className="link-quiet">{t("admin.users")} <Icon name="arrowUpRight" /></NextLink>
          </div>
          {users.total ? (
            <div className="spark" role="img" aria-label={t("admin.weeklyLabel", { list: users.weeks.map((w) => w.count).join(", ") })}>
              {users.weeks.map((week, index) => (
                <div key={week.start} className="spark__col">
                  <span className="spark__value">{week.count}</span>
                  <span className={`spark__bar ${index === users.weeks.length - 1 ? "spark__bar--current" : ""}`} style={{ height: `${Math.max(3, (week.count / maxWeek) * 100)}%`, "--i": index }} />
                  <span className="spark__label">{fmt.date(week.end, { day: "numeric", month: "short" })}</span>
                </div>
              ))}
            </div>
          ) : <EmptyState icon="users" title={t("admin.noUsers")}>{t("admin.noUsersText")}</EmptyState>}
        </section>

        <section className="card card--pad reveal" style={{ "--i": 3 }} aria-labelledby="sync-title">
          <div className="card-head">
            <div><span className="eyebrow">SportScore</span><h2 id="sync-title" className="h2">{t("admin.lastSync")}</h2></div>
            <NextLink href="/admin/data" className="link-quiet">{t("admin.dataFeed")} <Icon name="arrowUpRight" /></NextLink>
          </div>
          {sync ? (
            <div className="stack">
              {lastRun ? (
                <Alert tone={lastRun.error ? "danger" : "success"} title={lastRun.error ? t("admin.syncFailed") : t("admin.syncOk")}>
                  {fmt.dateTime(lastRun.completed_at || lastRun.started_at)} · {fmt.relative(lastRun.completed_at || lastRun.started_at)} · {t("admin.syncLine", { n: lastRun.fixture_count, r: lastRun.result_count })}{lastRun.error ? ` · ${message(lastRun.error)}` : ""}
                </Alert>
              ) : <Alert tone="warning">{t("admin.syncEmpty")}</Alert>}
              <div className="grid-3" style={{ "--gap": "10px" }}>
                <div className="metric"><small>{t("admin.totalMatches")}</small><strong>{sync.totals.total}</strong></div>
                <div className="metric"><small>{t("admin.finished")}</small><strong className="text-green">{sync.totals.finished}</strong></div>
                <div className="metric"><small>{t("admin.scheduled")}</small><strong className="text-blue">{sync.totals.scheduled}</strong></div>
              </div>
            </div>
          ) : <Alert tone="neutral">{rich("admin.noLocalDb", { code: (x) => <span className="code">{x}</span> })}</Alert>}
        </section>
      </div>

      <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
        <section className="card card--pad reveal" style={{ "--i": 4 }} aria-labelledby="health-title">
          <div className="card-head"><div><span className="eyebrow">{t("admin.system")}</span><h2 id="health-title" className="h2">{t("admin.configTitle")}</h2></div></div>
          <div className="health-list">
            <Health label={t("admin.accountDb")} ok okText={environment.accountStore === "supabase" ? "Supabase" : t("admin.localSqlite")} hint={environment.accountStore === "supabase" ? "app_users, app_audit_log, app_feedback" : "data/app.sqlite"} />
            <Health label={t("admin.sharedStore")} ok={environment.cloudData} okText="Supabase app_state" offText={t("admin.browserStore")} hint={hydrated ? message(cloudStatus) : t("admin.checking")} />
            <Health label={t("admin.resetMail")} ok={environment.mail} okText={t("admin.enabled")} offText={t("admin.adminLink")} hint={environment.mail ? t("admin.viaResend") : t("admin.toFeedback")} />
            <Health label={t("admin.registration")} ok={environment.registration} okText={t("admin.open")} offText={t("admin.closed")} hint="APP_ALLOW_REGISTRATION" />
          </div>
        </section>

        <section className="card card--pad reveal" style={{ "--i": 5 }} aria-labelledby="backup-title">
          <div className="card-head"><div><span className="eyebrow">{t("admin.backupEyebrow")}</span><h2 id="backup-title" className="h2">{t("admin.backupTitle")}</h2><p>{t("admin.backupText")}</p></div></div>
          <div className="stack">
            <div className="health-item">
              <div className="stack" style={{ "--gap": "2px" }}><span className="strong" style={{ color: "var(--text)" }}>{t("admin.fixturesScoresPicks")}</span><span className="subtle xs">{hydrated ? t("admin.storeCounts", { f: fixtures.length, r: results.length, p: forecasts.length, where: cloudEnabled ? t("admin.inCloud") : t("admin.inBrowser") }) : t("common.loading")}</span></div>
              <NextLink href="/admin/settings" className="btn btn--sm"><Icon name="database" /> {t("admin.dataManagement")}</NextLink>
            </div>
            <div className="health-item"><span className="strong" style={{ color: "var(--text)" }}>{t("admin.userList")}</span><ExportButtons type="users" /></div>
            <NotificationRun mailReady={environment.mail} />
            <div className="health-item"><span className="strong" style={{ color: "var(--text)" }}>{t("admin.auditLog")}</span><ExportButtons type="audit" /></div>
            <div className="health-item"><span className="strong" style={{ color: "var(--text)" }}>{t("admin.feedbackErrors")}</span><ExportButtons type="feedback" /></div>
          </div>
        </section>
      </div>
    </div>
  );
}
