"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/ui-format";
import { CopyBox, ExportButtons, KIND_LABEL, Pager, adminSend, useAdminFetch } from "./shared";

const kindBadge = { feedback: "badge--info", error: "badge--danger", reset_request: "badge--warning" };

export function AdminFeedback() {
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(null);
  const [links, setLinks] = useState({});
  const [busyId, setBusyId] = useState("");
  const { data, error, loading, reload } = useAdminFetch(`/api/admin/feedback?page=${page}&kind=${kind}&status=${status}`);

  const toggle = async (item) => {
    setBusyId(item.id);
    try {
      await adminSend(`/api/admin/feedback/${item.id}`, "PATCH", { status: item.status === "open" ? "resolved" : "open" });
      setNotice({ tone: "success", text: item.status === "open" ? "Kayıt çözüldü olarak işaretlendi." : "Kayıt yeniden açıldı." });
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
          <label htmlFor="fb-kind">Tür</label>
          <div className="select-wrap"><select id="fb-kind" className="select" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}><option value="">Tüm türler</option><option value="feedback">Geri bildirim</option><option value="error">Uygulama hatası</option><option value="reset_request">Parola sıfırlama</option></select></div>
        </div>
        <div className="field">
          <label htmlFor="fb-status">Durum</label>
          <div className="select-wrap"><select id="fb-status" className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="open">Açık</option><option value="resolved">Çözüldü</option><option value="">Tümü</option></select></div>
        </div>
        <div className="toolbar__end"><ExportButtons type="feedback" /></div>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <section className="card card--pad reveal" style={{ "--i": 1 }} aria-label="Geri bildirim kayıtları">
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? (
          <div className="stack stack-sm">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 80 }} />)}</div>
        ) : data.rows.length ? (
          <div className="stack" aria-busy={loading}>
            {data.rows.map((item) => (
              <article key={item.id} className="inset stack stack-sm">
                <div className="row row--between row--wrap">
                  <div className="row row--wrap" style={{ "--gap": "8px" }}>
                    <span className={`badge ${kindBadge[item.kind]}`}>{KIND_LABEL[item.kind]}</span>
                    {item.meta?.category && <span className="badge badge--neutral">{item.meta.category}</span>}
                    <span className={`badge badge--dot ${item.status === "open" ? "badge--warning" : "badge--success"}`}>{item.status === "open" ? "Açık" : "Çözüldü"}</span>
                  </div>
                  <span className="subtle xs" title={formatDateTime(item.created_at)}>{relativeTime(item.created_at)}</span>
                </div>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.message}</p>
                <div className="row row--between row--wrap subtle xs">
                  <span>{item.user_email || "Anonim"}{item.page ? ` · ${item.page}` : ""}{item.meta?.digest ? ` · kod ${item.meta.digest}` : ""}{item.resolved_by ? ` · çözen: ${item.resolved_by}` : ""}</span>
                  <div className="row" style={{ "--gap": "6px" }}>
                    {item.kind === "reset_request" && item.status === "open" && item.user_id && !links[item.id] && <button type="button" className="btn btn--sm btn--secondary" onClick={() => createLink(item)} disabled={busyId === item.id}><Icon name="key" /> Sıfırlama bağlantısı oluştur</button>}
                    <button type="button" className="btn btn--sm" onClick={() => toggle(item)} disabled={busyId === item.id}><Icon name={item.status === "open" ? "check" : "refresh"} /> {item.status === "open" ? "Çözüldü" : "Yeniden aç"}</button>
                  </div>
                </div>
                {links[item.id] && <CopyBox value={links[item.id].link} note={`${links[item.id].validHours} saat geçerli, tek kullanımlık. Kullanıcıya güvenli bir kanaldan iletin; ardından kaydı çözüldü olarak işaretleyin.`} />}
              </article>
            ))}
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </div>
        ) : <EmptyState icon="message" title={status === "open" ? "Açık kayıt yok" : "Kayıt bulunamadı"}>Kullanıcı geri bildirimleri, uygulama hataları ve parola sıfırlama talepleri burada listelenir.</EmptyState>}
      </section>
    </div>
  );
}
