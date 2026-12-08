"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { CopyBox, ExportButtons, Pager, adminSend, kindLabel, useAdminFetch } from "./shared";
import { useI18n } from "@/components/i18n";

const kindBadge = { feedback: "badge--info", error: "badge--danger", reset_request: "badge--warning" };

export function AdminFeedback() {
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(null);
  const [links, setLinks] = useState({});
  const [busyId, setBusyId] = useState("");
  const { t, fmt, message } = useI18n();
  const categoryKey = { "öneri": "misc.fbSuggestion", veri: "misc.fbData", "tasarım": "misc.fbDesign", hata: "misc.fbBug", "diğer": "misc.fbOther" };
  const { data, error, loading, reload } = useAdminFetch(`/api/admin/feedback?page=${page}&kind=${kind}&status=${status}`);

  const toggle = async (item) => {
    setBusyId(item.id);
    try {
      await adminSend(`/api/admin/feedback/${item.id}`, "PATCH", { status: item.status === "open" ? "resolved" : "open" });
      setNotice({ tone: "success", text: item.status === "open" ? t("admin.fbResolved") : t("admin.fbReopened") });
      reload();
    } catch (err) { setNotice({ tone: "danger", text: err.message }); } finally { setBusyId(""); }
  };
  const createLink = async (item) => {
    setBusyId(item.id);
    try {
      const result = await adminSend(`/api/admin/users/${item.user_id}/reset-link`, "POST");
      setLinks((l) => ({ ...l, [item.id]: result }));
    } catch (err) { setNotice({ tone: "danger", text: err.message }); } finally { setBusyId(""); }
  };

  return (
    <div className="stack stack-lg">
      <div className="toolbar reveal">
        <div className="field">
          <label htmlFor="fb-kind">{t("admin.type")}</label>
          <div className="select-wrap"><select id="fb-kind" className="select" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}><option value="">{t("admin.allTypes")}</option><option value="feedback">{t("admin.kindFeedback")}</option><option value="error">{t("admin.kindError")}</option><option value="reset_request">{t("admin.kindReset")}</option></select></div>
        </div>
        <div className="field">
          <label htmlFor="fb-status">{t("admin.status")}</label>
          <div className="select-wrap"><select id="fb-status" className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="open">{t("admin.open")}</option><option value="resolved">{t("admin.resolved")}</option><option value="">{t("admin.all")}</option></select></div>
        </div>
        <div className="toolbar__end"><ExportButtons type="feedback" /></div>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <section className="card card--pad reveal" style={{ "--i": 1 }} aria-label={t("admin.fbRecords")}>
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? (
          <div className="stack stack-sm">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 80 }} />)}</div>
        ) : data.rows.length ? (
          <div className="stack" aria-busy={loading}>
            {data.rows.map((item) => (
              <article key={item.id} className="inset stack stack-sm">
                <div className="row row--between row--wrap">
                  <div className="row row--wrap" style={{ "--gap": "8px" }}>
                    <span className={`badge ${kindBadge[item.kind]}`}>{kindLabel(t, item.kind)}</span>
                    {item.meta?.category && <span className="badge badge--neutral">{categoryKey[item.meta.category] ? t(categoryKey[item.meta.category]) : item.meta.category}</span>}
                    <span className={`badge badge--dot ${item.status === "open" ? "badge--warning" : "badge--success"}`}>{item.status === "open" ? t("admin.open") : t("admin.resolved")}</span>
                  </div>
                  <span className="subtle xs" title={fmt.dateTime(item.created_at)}>{fmt.relative(item.created_at)}</span>
                </div>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.kind === "reset_request" ? message(item.message) : item.message}</p>
                <div className="row row--between row--wrap subtle xs">
                  <span>{item.user_email || t("admin.anonymous")}{item.page ? ` · ${item.page}` : ""}{item.meta?.digest ? t("admin.code", { code: item.meta.digest }) : ""}{item.resolved_by ? t("admin.resolvedBy", { name: item.resolved_by }) : ""}</span>
                  <div className="row" style={{ "--gap": "6px" }}>
                    {item.kind === "reset_request" && item.status === "open" && item.user_id && !links[item.id] && <button type="button" className="btn btn--sm btn--secondary" onClick={() => createLink(item)} disabled={busyId === item.id}><Icon name="key" /> {t("admin.createResetLink")}</button>}
                    <button type="button" className="btn btn--sm" onClick={() => toggle(item)} disabled={busyId === item.id}><Icon name={item.status === "open" ? "check" : "refresh"} /> {item.status === "open" ? t("admin.resolved") : t("admin.reopen")}</button>
                  </div>
                </div>
                {links[item.id] && <CopyBox value={links[item.id].link} note={t("admin.fbLinkNote", { hours: links[item.id].validHours })} />}
              </article>
            ))}
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </div>
        ) : <EmptyState icon="message" title={status === "open" ? t("admin.noOpen") : t("admin.notFound")}>{t("admin.fbEmpty")}</EmptyState>}
      </section>
    </div>
  );
}
