"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/ui-format";
import { EXTRA_BADGES, MAX_EXTRA_BADGES } from "@/lib/plans.mjs";
import { ExtraBadges, PlanBadge } from "@/components/membership";
import { CopyBox, ExportButtons, Pager, STATUS_LABEL, adminSend, useAdminFetch } from "./shared";

function ConfirmDialog({ action, onCancel, onConfirm, busy }) {
  const [typed, setTyped] = useState("");
  useEffect(() => { setTyped(""); }, [action]);
  if (!action) return null;
  const needsType = Boolean(action.typeToConfirm);
  return (
    <div className="dialog-backdrop" onMouseDown={onCancel}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog__head"><h2 id="confirm-title" className="h2">{action.title}</h2></div>
        <p className="muted">{action.text}</p>
        {needsType && (
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="confirm-type">Onaylamak için <b>{action.typeToConfirm}</b> yazın</label>
            <input id="confirm-type" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        )}
        <div className="dialog__foot">
          <button type="button" className="btn btn--ghost" onClick={onCancel} autoFocus>Vazgeç</button>
          <button type="button" className={`btn ${action.danger ? "btn--danger" : "btn--primary"}`} onClick={onConfirm} disabled={busy || (needsType && typed.trim().toLowerCase() !== action.typeToConfirm.toLowerCase())}>{busy ? <><span className="spinner" /> İşleniyor…</> : action.confirm}</button>
        </div>
      </div>
    </div>
  );
}

const initials = (name) => String(name || "?").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toLocaleUpperCase("tr");
const DURATIONS = [["1m", "1 ay"], ["3m", "3 ay"], ["6m", "6 ay"], ["12m", "12 ay"], ["unlimited", "Süresiz"]];

function UserEditor({ user, self, onClose, onAction, busy }) {
  const m = user.membership;
  const [duration, setDuration] = useState("1m");
  const [badges, setBadges] = useState(user.badges || []);
  useEffect(() => { setBadges(user.badges || []); }, [user]);
  const toggleBadge = (b) => setBadges((list) => (list.includes(b) ? list.filter((x) => x !== b) : list.length >= MAX_EXTRA_BADGES ? list : [...list, b]));
  const badgesChanged = JSON.stringify([...badges].sort()) !== JSON.stringify([...(user.badges || [])].sort());
  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <div className="dialog dialog--wide user-editor" role="dialog" aria-modal="true" aria-labelledby="editor-title" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
        <div className="dialog__head">
          <div className="row" style={{ "--gap": "12px", minWidth: 0 }}>
            <span className="avatar avatar--md" aria-hidden="true">{initials(user.name)}</span>
            <div style={{ minWidth: 0 }}>
              <h2 id="editor-title" className="h3 truncate">{user.name}{self && <span className="subtle xs"> (siz)</span>}</h2>
              <span className="subtle xs truncate">{user.email}</span>
              <div className="row row--wrap" style={{ "--gap": "6px", marginTop: 6 }}><PlanBadge membership={m} size="sm" /><ExtraBadges badges={m.extraBadges} /></div>
            </div>
          </div>
          <button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={onClose} aria-label="Kapat"><Icon name="close" /></button>
        </div>

        <div className="editor-grid">
          <section className="editor-block">
            <h3><Icon name="sparkles" /> Üyelik</h3>
            {m.isAdmin ? <p className="subtle small">Yöneticiler tüm özelliklere sahiptir; plan gerekmez.</p> : (
              <>
                <p className="subtle small">{m.tier === "premium" ? (m.trial ? `Premium deneme · ${m.daysLeft} gün kaldı` : m.expiresAt ? `Premium · ${formatDateTime(m.expiresAt, { day: "numeric", month: "long", year: "numeric" })} tarihine kadar` : "Premium · süresiz") : "Ücretsiz üye"}{user.signupPlan === "premium" ? " · kayıtta Premium seçti" : ""}</p>
                <div className="row row--wrap" style={{ "--gap": "8px", alignItems: "flex-end" }}>
                  <div className="field"><label htmlFor="ed-duration">Süre</label><div className="select-wrap"><select id="ed-duration" className="select" value={duration} onChange={(e) => setDuration(e.target.value)}>{DURATIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div></div>
                  <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={() => onAction({ kind: "patch", patch: { plan: "premium", duration }, title: "Premium verilsin mi?", text: `${user.email} ödeme yapmadan ${DURATIONS.find(([v]) => v === duration)[1].toLowerCase()} Premium olacak.`, confirm: "Premium ver" })}><Icon name="sparkles" /> Premium ver</button>
                  {m.tier === "premium" && <button type="button" className="btn btn--sm" disabled={busy} onClick={() => onAction({ kind: "patch", patch: { plan: "free" }, title: "Ücretsiz üyeliğe çekilsin mi?", text: `${user.email} Premium özelliklerini kaybedecek${m.trial ? " (deneme süresi de sona erer)" : ""}. Özel rozetler gizlenir.`, confirm: "Üye yap", danger: true })}>Üyeye çek</button>}
                </div>
              </>
            )}
          </section>

          <section className="editor-block">
            <h3><Icon name="award" /> Özel rozetler <span className="subtle xs">en fazla {MAX_EXTRA_BADGES}</span></h3>
            {!m.isPremium ? <p className="subtle small">Özel rozetler yalnızca Premium ve yönetici hesaplarına takılabilir.</p> : (
              <>
                <div className="badge-picker">
                  {EXTRA_BADGES.map((b) => (
                    <button key={b} type="button" aria-pressed={badges.includes(b)} disabled={!badges.includes(b) && badges.length >= MAX_EXTRA_BADGES} onClick={() => toggleBadge(b)}><Icon name={badges.includes(b) ? "check" : "award"} />{b}</button>
                  ))}
                </div>
                <button type="button" className="btn btn--sm" style={{ marginTop: 10 }} disabled={!badgesChanged || busy} onClick={() => onAction({ kind: "patch", patch: { badges }, title: "Rozetler güncellensin mi?", text: badges.length ? `${user.email}: ${badges.join(", ")}` : `${user.email} için özel rozetler kaldırılacak.`, confirm: "Kaydet" })}>Rozetleri kaydet</button>
              </>
            )}
          </section>

          <section className="editor-block">
            <h3><Icon name="shield" /> Rol ve erişim</h3>
            <div className="row row--wrap" style={{ "--gap": "8px" }}>
              <button type="button" className="btn btn--sm" disabled={self || busy} title={self ? "Kendi rolünüzü değiştiremezsiniz" : undefined} onClick={() => onAction({ kind: "patch", patch: { role: user.role === "admin" ? "user" : "admin" }, title: user.role === "admin" ? "Yönetici yetkisi kaldırılsın mı?" : "Yönetici yetkisi verilsin mi?", text: user.role === "admin" ? `${user.email} normal üye olacak ve açık oturumları kapatılacak.` : `${user.email} yönetim paneline, kullanıcı listesine ve denetim kaydına erişebilecek.`, confirm: user.role === "admin" ? "Yetkiyi kaldır" : "Yönetici yap", danger: user.role === "admin" })}>{user.role === "admin" ? "Üye yap" : "Yönetici yap"}</button>
              <button type="button" className={`btn btn--sm ${user.status === "active" ? "btn--danger" : ""}`} disabled={self || busy} onClick={() => onAction({ kind: "patch", patch: { status: user.status === "active" ? "disabled" : "active" }, title: user.status === "active" ? "Kullanıcı engellensin mi?" : "Engel kaldırılsın mı?", text: user.status === "active" ? `${user.email} siteye giriş yapamayacak ve tüm oturumları hemen kapanacak. Kayıtları silinmez.` : `${user.email} yeniden giriş yapabilecek.`, confirm: user.status === "active" ? "Engelle" : "Engeli kaldır", danger: user.status === "active" })}>{user.status === "active" ? <><Icon name="lock" /> Engelle</> : "Engeli kaldır"}</button>
              <button type="button" className="btn btn--sm btn--ghost" disabled={user.status !== "active" || busy} onClick={() => onAction({ kind: "reset", title: "Parola sıfırlama bağlantısı oluşturulsun mu?", text: `${user.email} için 24 saat geçerli, tek kullanımlık bir bağlantı oluşturulacak.`, confirm: "Bağlantı oluştur" })}><Icon name="key" /> Sıfırlama bağlantısı</button>
            </div>
          </section>

          <section className="editor-block editor-block--danger">
            <h3><Icon name="trash" /> Kaydı sil</h3>
            <p className="subtle small">Hesap, açılan analizler, kişisel tahminler ve Premium talepleri kalıcı olarak silinir. Denetim kaydında yalnızca silme işlemi ve e-posta kalır.</p>
            <button type="button" className="btn btn--danger btn--sm" disabled={self || busy} onClick={() => onAction({ kind: "delete", title: "Kullanıcı kalıcı olarak silinsin mi?", text: `${user.name} (${user.email}) ve tüm kişisel kayıtları geri alınamaz şekilde silinecek.`, confirm: "Kalıcı olarak sil", danger: true, typeToConfirm: user.email })}>Kullanıcıyı sil</button>
          </section>
        </div>
        <p className="subtle xs" style={{ marginTop: 14 }}>Kayıt: {formatDateTime(user.createdAt)} · Son etkinlik: {relativeTime(user.lastSeenAt || user.lastLoginAt)}{user.favoriteTeam ? ` · Takımı: ${user.favoriteTeam}` : ""}</p>
      </div>
    </div>
  );
}

export function AdminUsers({ currentUserId }) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [plan, setPlan] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [resetLink, setResetLink] = useState(null);
  useEffect(() => { const t = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const url = `/api/admin/users?page=${page}&q=${encodeURIComponent(query)}&role=${role}&status=${status}&plan=${plan}`;
  const { data, error, loading, reload } = useAdminFetch(url);

  const run = async () => {
    if (!pending) return;
    const user = editing;
    setBusy(true);
    try {
      if (pending.kind === "reset") {
        const result = await adminSend(`/api/admin/users/${user.id}/reset-link`, "POST");
        setResetLink({ email: user.email, ...result });
        setNotice({ tone: "success", text: `${user.email} için sıfırlama bağlantısı oluşturuldu.` });
        setEditing(null);
      } else if (pending.kind === "delete") {
        await adminSend(`/api/admin/users/${user.id}`, "DELETE");
        setNotice({ tone: "success", text: `${user.email} kalıcı olarak silindi.` });
        setEditing(null);
        reload();
      } else {
        const result = await adminSend(`/api/admin/users/${user.id}`, "PATCH", pending.patch);
        setNotice({ tone: "success", text: `${user.email} güncellendi.` });
        if (result?.user) setEditing(result.user);
        reload();
      }
    } catch (err) {
      setNotice({ tone: "danger", text: err.message });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <div className="stack stack-lg">
      <div className="toolbar reveal">
        <div className="field field--grow">
          <label htmlFor="user-search">Ara</label>
          <div className="input-icon"><Icon name="search" /><input id="user-search" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad veya e-posta" /></div>
        </div>
        <div className="field">
          <label htmlFor="user-plan">Üyelik</label>
          <div className="select-wrap"><select id="user-plan" className="select" value={plan} onChange={(e) => { setPlan(e.target.value); setPage(1); }}><option value="">Tüm üyelikler</option><option value="premium">Premium (deneme dahil)</option><option value="free">Ücretsiz</option></select></div>
        </div>
        <div className="field">
          <label htmlFor="user-role">Rol</label>
          <div className="select-wrap"><select id="user-role" className="select" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">Tüm roller</option><option value="admin">Yönetici</option><option value="user">Üye</option></select></div>
        </div>
        <div className="field">
          <label htmlFor="user-status">Durum</label>
          <div className="select-wrap"><select id="user-status" className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Tüm durumlar</option><option value="active">Etkin</option><option value="disabled">Engelli</option></select></div>
        </div>
        <div className="toolbar__end"><ExportButtons type="users" /></div>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {resetLink && (
        <div className="card card--pad reveal">
          <div className="card-head"><div><span className="eyebrow">Tek kullanımlık bağlantı</span><h2 className="h3">{resetLink.email}</h2></div><button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={() => setResetLink(null)} aria-label="Kapat"><Icon name="close" /></button></div>
          <CopyBox value={resetLink.link} note={`${resetLink.validHours} saat geçerli. Bu bağlantı yeniden gösterilmez; denetim kaydına yalnızca oluşturulduğu bilgisi yazılır.`} />
        </div>
      )}

      <section className="card card--pad reveal" style={{ "--i": 1 }} aria-label="Kullanıcı listesi">
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? (
          <div className="stack stack-sm">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 52 }} />)}</div>
        ) : data.rows.length ? (
          <>
            <div className="table-wrap" aria-busy={loading}>
              <table className="table" style={{ minWidth: 900 }}>
                <thead><tr><th>Kullanıcı</th><th>Üyelik</th><th>Durum</th><th>Kayıt</th><th>Son etkinlik</th><th style={{ textAlign: "right" }}>İşlemler</th></tr></thead>
                <tbody>
                  {data.rows.map((user) => {
                    const self = String(user.id) === String(currentUserId);
                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="cell-team">
                            <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
                            <div style={{ minWidth: 0 }}><div className="cell-team__name">{user.name}{self && <span className="subtle xs"> (siz)</span>}</div><div className="cell-team__meta truncate">{user.email}</div></div>
                          </div>
                        </td>
                        <td>
                          <div className="row row--wrap" style={{ "--gap": "6px" }}><PlanBadge membership={user.membership} size="sm" /><ExtraBadges badges={user.membership?.extraBadges} /></div>
                          {user.membership?.trial && <div className="subtle xs" style={{ marginTop: 4 }}>{user.membership.daysLeft} gün deneme kaldı</div>}
                        </td>
                        <td><span className={`badge badge--dot ${user.status === "active" ? "badge--success" : "badge--danger"}`}>{user.status === "active" ? STATUS_LABEL.active : "Engelli"}</span></td>
                        <td className="small" title={formatDateTime(user.createdAt)}>{formatDateTime(user.createdAt, { day: "numeric", month: "short", year: "numeric" })}</td>
                        <td className="small" title={user.lastSeenAt ? formatDateTime(user.lastSeenAt) : undefined}>{relativeTime(user.lastSeenAt || user.lastLoginAt)}</td>
                        <td><div className="row row--end"><button type="button" className="btn btn--sm" onClick={() => setEditing(user)}><Icon name="edit" /> Düzenle</button></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <EmptyState icon="users" title="Kullanıcı bulunamadı">{query || role || status || plan ? "Filtrelerle eşleşen hesap yok." : "Henüz kayıtlı kullanıcı yok."}</EmptyState>}
      </section>
      <p className="subtle xs">Gizlilik: Bu ekranda yalnızca hizmetin işletilmesi için gereken bilgiler (ad, e-posta, rol, üyelik, durum ve oturum zamanları) gösterilir. Parolalar, oturum anahtarları ve kullanıcı notları hiçbir zaman görüntülenmez. Tüm değişiklikler denetim kaydına yazılır.</p>
      {editing && <UserEditor user={editing} self={String(editing.id) === String(currentUserId)} busy={busy} onClose={() => setEditing(null)} onAction={setPending} />}
      <ConfirmDialog action={pending} busy={busy} onCancel={() => setPending(null)} onConfirm={run} />
    </div>
  );
}
