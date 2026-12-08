"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { premiumPrice } from "@/lib/i18n/index.mjs";
import { Pager, adminSend, useAdminFetch } from "./shared";
import { useI18n } from "@/components/i18n";

// [badge class, catalog key in the admin namespace]
const STATUS = { open: ["badge--warning", "reqOpen"], approved: ["badge--success", "reqApproved"], rejected: ["badge--neutral", "reqRejected"] };
const SOURCE = { signup: "srcSignup", app: "srcApp" };

export function AdminPlanRequests() {
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [duration, setDuration] = useState({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState(null);
  const { t, fmt, message } = useI18n();
  const { data, error, reload } = useAdminFetch(`/api/admin/plan-requests?status=${status}&page=${page}`);

  const act = async (row, action) => {
    setBusy(row.id);
    try {
      await adminSend(`/api/admin/plan-requests/${row.id}`, "PATCH", { action, duration: duration[row.id] || "1m" });
      setNotice({ tone: "success", text: action === "approve" ? t("admin.approvedNotice", { email: row.user_email }) : t("admin.rejectedNotice", { email: row.user_email }) });
      reload();
    } catch (err) {
      setNotice({ tone: "danger", text: err.message });
    } finally { setBusy(""); }
  };

  return (
    <div className="stack stack-lg">
      <Alert tone="info" title={t("admin.paymentTitle")}>{t("admin.paymentText", { tr: premiumPrice("tr").perMonth, en: premiumPrice("en").perMonth })}</Alert>
      <div className="tabs" role="tablist" aria-label={t("admin.requestStatus")}>
        {Object.entries(STATUS).map(([key, [, label]]) => <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => { setStatus(key); setPage(1); }}>{t(`admin.${label}`)}</button>)}
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <section className="card card--pad" aria-label={t("admin.requestsLabel")}>
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? <div className="skeleton" style={{ height: 160 }} /> : data.rows.length ? (
          <>
            <div className="table-wrap">
              <table className="table" style={{ minWidth: 780 }}>
                <thead><tr><th>{t("admin.thUser")}</th><th>{t("admin.thSource")}</th><th>{t("admin.thDate")}</th><th>{t("admin.thStatus")}</th><th style={{ textAlign: "right" }}>{t("admin.thAction")}</th></tr></thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id}>
                      <td><div className="strong small">{row.user_name || "—"}</div><div className="subtle xs">{row.user_email}</div></td>
                      <td className="small">{SOURCE[row.source] ? t(`admin.${SOURCE[row.source]}`) : row.source}</td>
                      <td className="small" title={fmt.dateTime(row.created_at)}>{fmt.relative(row.created_at)}</td>
                      <td><span className={`badge ${STATUS[row.status][0]}`}>{t(`admin.${STATUS[row.status][1]}`)}</span>{row.resolved_by && <div className="subtle xs" style={{ marginTop: 4 }}>{row.resolved_by}{row.note ? ` · ${message(row.note)}` : ""}</div>}</td>
                      <td>
                        {row.status === "open" ? (
                          <div className="row row--end row--wrap" style={{ "--gap": "6px" }}>
                            <div className="select-wrap select-wrap--sm"><select className="select" aria-label={t("admin.duration")} value={duration[row.id] || "1m"} onChange={(e) => setDuration({ ...duration, [row.id]: e.target.value })}><option value="1m">{t("admin.dur1")}</option><option value="3m">{t("admin.dur3")}</option><option value="6m">{t("admin.dur6")}</option><option value="12m">{t("admin.dur12")}</option><option value="unlimited">{t("admin.durUnlimited")}</option></select></div>
                            <button type="button" className="btn btn--primary btn--sm" disabled={busy === row.id} onClick={() => act(row, "approve")}><Icon name="check" /> {t("admin.approve")}</button>
                            <button type="button" className="btn btn--sm" disabled={busy === row.id} onClick={() => act(row, "reject")}>{t("admin.reject")}</button>
                          </div>
                        ) : <span className="subtle xs">{fmt.dateTime(row.resolved_at)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <EmptyState icon="sparkles" title={status === "open" ? t("admin.noOpenRequests") : t("admin.noRecords")}>{t("admin.requestsHint")}</EmptyState>}
      </section>
    </div>
  );
}
