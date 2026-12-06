"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/ui-format";
import { PREMIUM_PRICE_TRY } from "@/lib/plans.mjs";
import { Pager, adminSend, useAdminFetch } from "./shared";

const STATUS = { open: ["badge--warning", "Bekliyor"], approved: ["badge--success", "Onaylandı"], rejected: ["badge--neutral", "Reddedildi"] };
const SOURCE = { signup: "Kayıtta Premium seçti", app: "Uygulama içinden" };

export function AdminPlanRequests() {
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [duration, setDuration] = useState({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState(null);
  const { data, error, reload } = useAdminFetch(`/api/admin/plan-requests?status=${status}&page=${page}`);

  const act = async (row, action) => {
    setBusy(row.id);
    try {
      await adminSend(`/api/admin/plan-requests/${row.id}`, "PATCH", { action, duration: duration[row.id] || "1m" });
      setNotice({ tone: "success", text: action === "approve" ? `${row.user_email} Premium yapıldı.` : `${row.user_email} talebi reddedildi.` });
      reload();
    } catch (err) {
      setNotice({ tone: "danger", text: err.message });
    } finally { setBusy(""); }
  };

  return (
    <div className="stack stack-lg">
      <Alert tone="info" title="Ödeme altyapısı henüz bağlı değil.">Premium ({PREMIUM_PRICE_TRY} TL/ay) talepleri burada toplanır. Ödemeyi teyit ettikten sonra süre seçip onaylayın; kullanıcı anında Premium olur. Ödeme sağlayıcısı eklendiğinde bu onay adımı otomatikleşebilir.</Alert>
      <div className="tabs" role="tablist" aria-label="Talep durumu">
        {Object.entries(STATUS).map(([key, [, label]]) => <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => { setStatus(key); setPage(1); }}>{label}</button>)}
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <section className="card card--pad" aria-label="Premium talepleri">
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? <div className="skeleton" style={{ height: 160 }} /> : data.rows.length ? (
          <>
            <div className="table-wrap">
              <table className="table" style={{ minWidth: 780 }}>
                <thead><tr><th>Kullanıcı</th><th>Kaynak</th><th>Tarih</th><th>Durum</th><th style={{ textAlign: "right" }}>İşlem</th></tr></thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id}>
                      <td><div className="strong small">{row.user_name || "—"}</div><div className="subtle xs">{row.user_email}</div></td>
                      <td className="small">{SOURCE[row.source] || row.source}</td>
                      <td className="small" title={formatDateTime(row.created_at)}>{relativeTime(row.created_at)}</td>
                      <td><span className={`badge ${STATUS[row.status][0]}`}>{STATUS[row.status][1]}</span>{row.resolved_by && <div className="subtle xs" style={{ marginTop: 4 }}>{row.resolved_by}{row.note ? ` · ${row.note}` : ""}</div>}</td>
                      <td>
                        {row.status === "open" ? (
                          <div className="row row--end row--wrap" style={{ "--gap": "6px" }}>
                            <div className="select-wrap select-wrap--sm"><select className="select" aria-label="Süre" value={duration[row.id] || "1m"} onChange={(e) => setDuration({ ...duration, [row.id]: e.target.value })}><option value="1m">1 ay</option><option value="3m">3 ay</option><option value="6m">6 ay</option><option value="12m">12 ay</option><option value="unlimited">Süresiz</option></select></div>
                            <button type="button" className="btn btn--primary btn--sm" disabled={busy === row.id} onClick={() => act(row, "approve")}><Icon name="check" /> Onayla</button>
                            <button type="button" className="btn btn--sm" disabled={busy === row.id} onClick={() => act(row, "reject")}>Reddet</button>
                          </div>
                        ) : <span className="subtle xs">{formatDateTime(row.resolved_at)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <EmptyState icon="sparkles" title={status === "open" ? "Bekleyen talep yok" : "Kayıt yok"}>Yeni Premium talepleri burada görünür.</EmptyState>}
      </section>
    </div>
  );
}
