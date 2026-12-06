"use client";

import { useState } from "react";
import { Alert, EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/ui-format";
import { AUDIT_LABELS, ExportButtons, Pager, ROLE_LABEL, STATUS_LABEL, useAdminFetch } from "./shared";

function detailText(row) {
  const d = row.details;
  if (!d || typeof d !== "object") return "";
  if (row.action === "admin.user_role") return `${ROLE_LABEL[d.from] || d.from} → ${ROLE_LABEL[d.to] || d.to}`;
  if (row.action === "admin.user_status") return `${STATUS_LABEL[d.from] || d.from} → ${STATUS_LABEL[d.to] || d.to}`;
  if (row.action === "admin.export") return `${d.format?.toUpperCase()} · ${d.rows} satır`;
  if (row.action === "admin.reset_link") return `${d.validHours} saat geçerli`;
  if (row.action === "auth.reset_request") return d.emailed ? "E-posta gönderildi" : "Yöneticiye iletildi";
  if (row.action === "admin.feedback_status") return d.status === "resolved" ? "Çözüldü" : "Yeniden açıldı";
  if (row.action === "auth.register") return d.role === "admin" ? "Yönetici olarak" : "";
  return "";
}
const tone = (action) => (action.startsWith("admin.") ? "badge--warning" : action === "auth.login_failed" ? "badge--danger" : action.startsWith("account.") ? "badge--violet" : "badge--info");

export function AdminAudit() {
  const [scope, setScope] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading } = useAdminFetch(`/api/admin/audit?page=${page}&scope=${scope}`);
  return (
    <div className="stack stack-lg">
      <div className="toolbar reveal">
        <div className="field">
          <label htmlFor="audit-scope">Kapsam</label>
          <div className="select-wrap"><select id="audit-scope" className="select" value={scope} onChange={(e) => { setScope(e.target.value); setPage(1); }}><option value="">Tüm işlemler</option><option value="admin">Yönetici işlemleri</option><option value="auth">Giriş ve kimlik doğrulama</option><option value="account">Hesap değişiklikleri</option></select></div>
        </div>
        <div className="toolbar__end"><ExportButtons type="audit" /></div>
      </div>
      <section className="card card--pad reveal" style={{ "--i": 1 }} aria-label="Denetim kaydı">
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? (
          <div className="stack stack-sm">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}</div>
        ) : data.rows.length ? (
          <>
            <div className="table-wrap" aria-busy={loading}>
              <table className="table table--compact" style={{ minWidth: 820 }}>
                <thead><tr><th>Tarih</th><th>İşlem</th><th>İşlemi yapan</th><th>Hedef</th><th>Ayrıntı</th></tr></thead>
                <tbody>{data.rows.map((row) => (
                  <tr key={row.id}>
                    <td className="xs" style={{ whiteSpace: "nowrap" }}>{formatDateTime(row.created_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                    <td><span className={`badge ${tone(row.action)}`}>{AUDIT_LABELS[row.action] || row.action}</span></td>
                    <td className="small">{row.actor_email || <span className="subtle">Sistem / anonim</span>}</td>
                    <td className="small">{row.target_label || "—"}</td>
                    <td className="xs subtle">{detailText(row)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <EmptyState icon="shield" title="Kayıt yok">Seçili kapsamda henüz işlem kaydı yok.</EmptyState>}
      </section>
      <p className="subtle xs">Denetim kaydı yalnızca eklenir; panelden silinemez veya düzenlenemez. Parolalar, oturum anahtarları ve sıfırlama bağlantıları kayda yazılmaz.</p>
    </div>
  );
}
