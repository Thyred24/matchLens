"use client";

import { useState } from "react";
import { Alert, EmptyState } from "@/components/ui";
import { ExportButtons, Pager, auditLabel, roleLabel, statusLabel, useAdminFetch } from "./shared";
import { useI18n } from "@/components/i18n";

function detailText(t, row) {
  const d = row.details;
  if (!d || typeof d !== "object") return "";
  if (row.action === "admin.user_role") return `${roleLabel(t, d.from)} → ${roleLabel(t, d.to)}`;
  if (row.action === "admin.user_status") return `${statusLabel(t, d.from)} → ${statusLabel(t, d.to)}`;
  if (row.action === "admin.export") return t("admin.rows", { format: d.format?.toUpperCase(), n: d.rows });
  if (row.action === "admin.reset_link") return t("admin.validHours", { n: d.validHours });
  if (row.action === "auth.reset_request") return d.emailed ? t("admin.emailSent") : t("admin.toAdmin");
  if (row.action === "admin.feedback_status") return d.status === "resolved" ? t("admin.resolved") : t("admin.fbReopened");
  // Premium price recorded on the server at request / sign-up time (amount + currency).
  const price = d.amount != null ? `${d.amount} ${d.currency || ""}`.trim() : "";
  if (row.action === "auth.register") return [d.role === "admin" ? t("admin.asAdmin") : "", price].filter(Boolean).join(" · ");
  if (row.action === "plan.request") return price;
  return "";
}
const tone = (action) => (action.startsWith("admin.") ? "badge--warning" : action === "auth.login_failed" ? "badge--danger" : action.startsWith("account.") ? "badge--violet" : "badge--info");

export function AdminAudit() {
  const [scope, setScope] = useState("");
  const [page, setPage] = useState(1);
  const { t, fmt } = useI18n();
  const { data, error, loading } = useAdminFetch(`/api/admin/audit?page=${page}&scope=${scope}`);
  return (
    <div className="stack stack-lg">
      <div className="toolbar reveal">
        <div className="field">
          <label htmlFor="audit-scope">{t("admin.scope")}</label>
          <div className="select-wrap"><select id="audit-scope" className="select" value={scope} onChange={(e) => { setScope(e.target.value); setPage(1); }}><option value="">{t("admin.allActions")}</option><option value="admin">{t("admin.adminActions")}</option><option value="auth">{t("admin.authActions")}</option><option value="account">{t("admin.accountActions")}</option></select></div>
        </div>
        <div className="toolbar__end"><ExportButtons type="audit" /></div>
      </div>
      <section className="card card--pad reveal" style={{ "--i": 1 }} aria-label={t("admin.auditLog")}>
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? (
          <div className="stack stack-sm">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}</div>
        ) : data.rows.length ? (
          <>
            <div className="table-wrap" aria-busy={loading}>
              <table className="table table--compact" style={{ minWidth: 820 }}>
                <thead><tr><th>{t("admin.thDate")}</th><th>{t("admin.thAuditAction")}</th><th>{t("admin.thActor")}</th><th>{t("admin.thTarget")}</th><th>{t("admin.thDetail")}</th></tr></thead>
                <tbody>{data.rows.map((row) => (
                  <tr key={row.id}>
                    <td className="xs" style={{ whiteSpace: "nowrap" }}>{fmt.dateTime(row.created_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                    <td><span className={`badge ${tone(row.action)}`}>{auditLabel(t, row.action)}</span></td>
                    <td className="small">{row.actor_email || <span className="subtle">{t("admin.systemActor")}</span>}</td>
                    <td className="small">{row.target_label || "—"}</td>
                    <td className="xs subtle">{detailText(t, row)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <EmptyState icon="shield" title={t("admin.noRecords")}>{t("admin.auditEmpty")}</EmptyState>}
      </section>
      <p className="subtle xs">{t("admin.auditFoot")}</p>
    </div>
  );
}
