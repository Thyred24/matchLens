"use client";

import NextLink from "next/link";
import { useState } from "react";
import { useFootballStore } from "@/components/store";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { CountUp } from "@/components/landing/motion";
import { formatDateTime, relativeTime } from "@/lib/ui-format";
import { ExportButtons, adminSend, useAdminFetch } from "./shared";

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
  const run = async () => {
    setState({ busy: true, text: "" });
    try {
      const r = await adminSend("/api/admin/notifications", "POST");
      setState({ busy: false, text: `${r.matches} maç · ${r.users} takipçi · ${r.sent} e-posta gönderildi${r.skipped ? `, ${r.skipped} atlandı` : ""}${r.failed ? `, ${r.failed} başarısız` : ""}.` });
    } catch (error) { setState({ busy: false, text: error.message }); }
  };
  return (
    <div className="health-item">
      <div className="stack" style={{ "--gap": "2px" }}><span className="strong" style={{ color: "var(--text)" }}>Maç günü e-postaları</span><span className="subtle xs">{state.text || (mailReady ? "Her sabah zamanlanmış görevle gider; buradan elle de tetiklenebilir. Aynı maç için ikinci kez gönderilmez." : "E-posta servisi yapılandırılmadı (RESEND_API_KEY).")}</span></div>
      <button type="button" className="btn btn--sm" disabled={!mailReady || state.busy} onClick={run}>{state.busy ? <><span className="spinner" /> Gönderiliyor…</> : <><Icon name="bell" /> Şimdi gönder</>}</button>
    </div>
  );
}

export function AdminOverview() {
  const { data, error, loading, reload } = useAdminFetch("/api/admin/stats");
  const { cloudEnabled, cloudStatus, fixtures, results, forecasts, hydrated } = useFootballStore();
  if (loading && !data) return <div className="grid-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 22 }} />)}</div>;
  if (error && !data) return <Alert tone="danger" title="Panel verileri alınamadı.">{error} <button type="button" className="link" style={{ background: "none", border: 0, cursor: "pointer" }} onClick={reload}>Tekrar dene</button></Alert>;
  const { users, feedback, sync, environment } = data;
  const maxWeek = Math.max(1, ...users.weeks.map((w) => w.count));
  const lastRun = sync?.lastRun;
  return (
    <div className="stack stack-lg">
      <div className="kpi-strip reveal">
        {[
          { label: "Kayıtlı kullanıcı", value: users.total, icon: "users", hint: `${users.admins} yönetici · ${users.disabled} engelli` },
          { label: "Premium", value: users.premium ?? 0, icon: "sparkles", tone: "brand", hint: `${users.trial ?? 0} deneme · ${users.free ?? 0} ücretsiz` },
          { label: "Aktif (7 gün)", value: users.active7, icon: "activity", tone: "brand", hint: `30 günde ${users.active30} aktif kullanıcı` },
          { label: "Yeni kayıt (7 gün)", value: users.new7, icon: "trendUp", tone: "green", hint: `30 günde ${users.new30} yeni kayıt` },
          { label: "Açık kayıt", value: feedback.openFeedback + feedback.openErrors + feedback.openResets + (feedback.openPlanRequests || 0), icon: "message", tone: feedback.openErrors || feedback.openPlanRequests ? "amber" : undefined, hint: `${feedback.openPlanRequests || 0} Premium talebi · ${feedback.openFeedback} geri bildirim · ${feedback.openErrors} hata · ${feedback.openResets} sıfırlama` },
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
            <div><span className="eyebrow">Kayıt eğilimi</span><h2 id="weeks-title" className="h2">Haftalık yeni hesaplar</h2><p>Son 8 hafta · en sağdaki sütun içinde bulunulan 7 gün</p></div>
            <NextLink href="/admin/users" className="link-quiet">Kullanıcılar <Icon name="arrowUpRight" /></NextLink>
          </div>
          {users.total ? (
            <div className="spark" role="img" aria-label={`Haftalık kayıtlar: ${users.weeks.map((w) => w.count).join(", ")}`}>
              {users.weeks.map((week, index) => (
                <div key={week.start} className="spark__col">
                  <span className="spark__value">{week.count}</span>
                  <span className={`spark__bar ${index === users.weeks.length - 1 ? "spark__bar--current" : ""}`} style={{ height: `${Math.max(3, (week.count / maxWeek) * 100)}%`, "--i": index }} />
                  <span className="spark__label">{new Date(`${week.end}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}</span>
                </div>
              ))}
            </div>
          ) : <EmptyState icon="users" title="Henüz kayıtlı kullanıcı yok">İlk kayıtlar geldikçe eğilim burada görünecek.</EmptyState>}
        </section>

        <section className="card card--pad reveal" style={{ "--i": 3 }} aria-labelledby="sync-title">
          <div className="card-head">
            <div><span className="eyebrow">SportScore</span><h2 id="sync-title" className="h2">Son eşitleme</h2></div>
            <NextLink href="/admin/data" className="link-quiet">Veri akışı <Icon name="arrowUpRight" /></NextLink>
          </div>
          {sync ? (
            <div className="stack">
              {lastRun ? (
                <Alert tone={lastRun.error ? "danger" : "success"} title={lastRun.error ? "Son eşitleme hata verdi." : "Son eşitleme başarılı."}>
                  {formatDateTime(lastRun.completed_at || lastRun.started_at)} · {relativeTime(lastRun.completed_at || lastRun.started_at)} · {lastRun.fixture_count} maç, {lastRun.result_count} sonuç{lastRun.error ? ` · ${lastRun.error}` : ""}
                </Alert>
              ) : <Alert tone="warning">Eşitleme geçmişi boş.</Alert>}
              <div className="grid-3" style={{ "--gap": "10px" }}>
                <div className="metric"><small>Toplam maç</small><strong>{sync.totals.total}</strong></div>
                <div className="metric"><small>Sonuçlanan</small><strong className="text-green">{sync.totals.finished}</strong></div>
                <div className="metric"><small>Planlanan</small><strong className="text-blue">{sync.totals.scheduled}</strong></div>
              </div>
            </div>
          ) : <Alert tone="neutral">Bu ortamda yerel SportScore veritabanı yok. Eşitleme betiği <span className="code">npm.cmd run sync:football</span> ile yerel makinede çalışır.</Alert>}
        </section>
      </div>

      <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
        <section className="card card--pad reveal" style={{ "--i": 4 }} aria-labelledby="health-title">
          <div className="card-head"><div><span className="eyebrow">Sistem</span><h2 id="health-title" className="h2">Yapılandırma durumu</h2></div></div>
          <div className="health-list">
            <Health label="Hesap veritabanı" ok okText={environment.accountStore === "supabase" ? "Supabase" : "Yerel SQLite"} hint={environment.accountStore === "supabase" ? "app_users, app_audit_log, app_feedback" : "data/app.sqlite"} />
            <Health label="Ortak maç/tahmin kaydı" ok={environment.cloudData} okText="Supabase app_state" offText="Tarayıcı kaydı" hint={hydrated ? cloudStatus : "Kontrol ediliyor…"} />
            <Health label="Parola sıfırlama e-postası" ok={environment.mail} okText="Etkin" offText="Yönetici bağlantısı" hint={environment.mail ? "Resend üzerinden gönderilir" : "Talepler Geri bildirim bölümüne düşer"} />
            <Health label="Yeni kayıt" ok={environment.registration} okText="Açık" offText="Kapalı" hint="APP_ALLOW_REGISTRATION" />
          </div>
        </section>

        <section className="card card--pad reveal" style={{ "--i": 5 }} aria-labelledby="backup-title">
          <div className="card-head"><div><span className="eyebrow">Yedek ve dışa aktarma</span><h2 id="backup-title" className="h2">Kayıt yedekleri</h2><p>Her dışa aktarma denetim kaydına yazılır. Parola özetleri hiçbir dışa aktarmada yer almaz.</p></div></div>
          <div className="stack">
            <div className="health-item">
              <div className="stack" style={{ "--gap": "2px" }}><span className="strong" style={{ color: "var(--text)" }}>Fikstür · skor · tahmin</span><span className="subtle xs">{hydrated ? `${fixtures.length} fikstür, ${results.length} skor, ${forecasts.length} tahmin · ${cloudEnabled ? "bulutta" : "bu tarayıcıda"}` : "Yükleniyor…"}</span></div>
              <NextLink href="/admin/settings" className="btn btn--sm"><Icon name="database" /> Veri yönetimi</NextLink>
            </div>
            <div className="health-item"><span className="strong" style={{ color: "var(--text)" }}>Kullanıcı listesi</span><ExportButtons type="users" /></div>
            <NotificationRun mailReady={environment.mail} />
            <div className="health-item"><span className="strong" style={{ color: "var(--text)" }}>Denetim kaydı</span><ExportButtons type="audit" /></div>
            <div className="health-item"><span className="strong" style={{ color: "var(--text)" }}>Geri bildirim ve hatalar</span><ExportButtons type="feedback" /></div>
          </div>
        </section>
      </div>
    </div>
  );
}
