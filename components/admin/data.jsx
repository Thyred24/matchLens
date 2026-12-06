"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState, Stat } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/ui-format";
import { adminSend, useAdminFetch } from "./shared";

const ISSUE_FILTERS = [["all", "Tümü"], ["missing_score", "Skor eksik"], ["duplicate", "Çift kayıt"], ["late_result", "Gecikmiş sonuç"], ["interrupted", "Ertelenen / iptal"]];

export function AdminData() {
  const sync = useAdminFetch("/api/admin/sync");
  const quality = useAdminFetch("/api/admin/data-quality");
  const [filter, setFilter] = useState("all");
  const [run, setRun] = useState({ busy: false, tone: "", text: "" });
  const syncNow = async () => {
    setRun({ busy: true, tone: "", text: "" });
    try {
      const r = await adminSend("/api/admin/football-sync", "POST", {});
      setRun({ busy: false, tone: r.failed ? "warning" : "success", text: `${r.from} – ${r.to}: ${r.matches} maç güncellendi (${r.results} sonuçlu)${r.failed ? `, ${r.failed}/${r.requests} istek başarısız` : ""}${r.stoppedEarly ? "; süre sınırı nedeniyle kısmi" : ""}.` });
      sync.reload(); quality.reload();
    } catch (error) { setRun({ busy: false, tone: "danger", text: error.message }); }
  };
  const s = sync.data, q = quality.data;
  const issues = q?.issues?.filter((issue) => filter === "all" || issue.type === filter) || [];

  return (
    <div className="stack stack-lg">
      <section className="card card--pad reveal" aria-labelledby="sync-history-title">
        <div className="card-head">
          <div><span className="eyebrow">SportScore eşitlemesi</span><h2 id="sync-history-title" className="h2">Eşitleme durumu</h2><p>{s?.source === "supabase" ? "Canlı sitede veriler Supabase'de tutulur; zamanlanmış görev her 15 dakikada son günleri SportScore'dan çeker." : <>Yerel kurulumda eşitleme <span className="code">npm run sync:football</span> ile çalışır.</>}</p></div>
          <div className="row" style={{ "--gap": "8px" }}>
            <button type="button" className="btn btn--sm" onClick={() => { sync.reload(); quality.reload(); }} disabled={sync.loading}><Icon name="refresh" /> Yenile</button>
            <button type="button" className="btn btn--primary btn--sm" onClick={syncNow} disabled={run.busy}>{run.busy ? <><span className="spinner" /> Eşitleniyor…</> : <><Icon name="download" /> Şimdi eşitle</>}</button>
          </div>
        </div>
        {run.text && <div style={{ marginBottom: 12 }}><Alert tone={run.tone}>{run.text}</Alert></div>}
        {!s ? (sync.error ? <Alert tone="danger">{sync.error}</Alert> : <div className="skeleton skeleton--block" />) : !s.available ? (
          <EmptyState icon="database" title="Eşitleme veritabanı yok">{s.reason}</EmptyState>
        ) : (
          <div className="stack">
            {s.lastRun && (
              <Alert tone={s.lastRun.error ? "danger" : "success"} title={s.lastRun.error ? "Son çalışma hata verdi:" : "Son çalışma başarılı."}>
                {s.lastRun.error ? `${s.lastRun.error} · ` : ""}{formatDateTime(s.lastRun.completed_at || s.lastRun.started_at)} ({relativeTime(s.lastRun.completed_at || s.lastRun.started_at)})
                {s.lastRun.error && s.lastSuccessfulRun ? ` · Son başarılı: ${formatDateTime(s.lastSuccessfulRun.completed_at)}` : ""}
              </Alert>
            )}
            <div className="grid-4" style={{ "--gap": "10px" }}>
              <div className="card card--flat"><Stat label="Kayıtlı maç" value={s.totals.total} hint={s.totals.firstDate ? `${s.totals.firstDate} → ${s.totals.lastDate}` : undefined} /></div>
              <div className="card card--flat"><Stat tone="green" label="Sonuçlanan" value={s.totals.finished} /></div>
              <div className="card card--flat"><Stat tone="blue" label="Planlanan" value={s.totals.scheduled} /></div>
              <div className="card card--flat"><Stat label="Son güncelleme" value={<span style={{ fontSize: "1.05rem" }}>{relativeTime(s.totals.lastUpdated)}</span>} hint={formatDateTime(s.totals.lastUpdated)} /></div>
            </div>
            <div className="grid-2" style={{ "--gap": "16px", alignItems: "start" }}>
              <div>
                <h3 className="h3" style={{ marginBottom: 10 }}>Organizasyon bazında</h3>
                <div className="table-wrap"><table className="table table--compact">
                  <thead><tr><th>Organizasyon</th><th className="num">Maç</th><th className="num">Sonuç</th><th>Son güncelleme</th></tr></thead>
                  <tbody>{s.competitions.map((c) => <tr key={c.competition}><td className="strong" style={{ fontWeight: 600 }}>{c.competition}</td><td className="num">{c.total}</td><td className="num">{c.finished}</td><td className="xs">{relativeTime(c.last_updated)}</td></tr>)}</tbody>
                </table></div>
              </div>
              <div>
                <h3 className="h3" style={{ marginBottom: 10 }}>Son çalışmalar</h3>
                <div className="table-wrap"><table className="table table--compact">
                  <thead><tr><th>Zaman</th><th>Durum</th><th className="num">Maç</th><th className="num">Sonuç</th></tr></thead>
                  <tbody>{s.runs.map((run) => (
                    <tr key={run.id}>
                      <td className="xs" title={run.season_list ? `Sezon: ${run.season_list}` : undefined}>{formatDateTime(run.started_at)}</td>
                      <td>{run.error ? <span className="badge badge--danger" title={run.error}>Hata</span> : <span className="badge badge--success">Başarılı</span>}</td>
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
          <div><span className="eyebrow">Veri kalitesi</span><h2 id="quality-title" className="h2">Eksik veya şüpheli kayıtlar</h2><p>Kontroller salt okunurdur; kayıtlar ve Elo hesapları bu ekrandan değiştirilmez. Düzeltme için sağlayıcıyı veya resmî kaynağı kontrol edip eşitlemeyi yeniden çalıştırın.</p></div>
        </div>
        {!q ? (quality.error ? <Alert tone="danger">{quality.error}</Alert> : <div className="skeleton skeleton--block" />) : !q.available ? (
          <EmptyState icon="search" title="Kontrol edilecek veri yok">{q.reason}</EmptyState>
        ) : (
          <div className="stack">
            <div className="grid-4" style={{ "--gap": "10px" }}>
              <div className="card card--flat"><Stat tone={q.counts.missingScore ? "red" : "green"} label="Skor eksik" value={q.counts.missingScore} /></div>
              <div className="card card--flat"><Stat tone={q.counts.duplicate ? "red" : "green"} label="Olası çift kayıt" value={q.counts.duplicate} /></div>
              <div className="card card--flat"><Stat tone={q.counts.late ? "amber" : "green"} label="Gecikmiş sonuç" value={q.counts.late} /></div>
              <div className="card card--flat"><Stat tone={q.counts.unknownTeam ? "amber" : "green"} label="Eşleşmeyen takım adı" value={q.counts.unknownTeam} /></div>
            </div>
            <p className="subtle xs">{q.checked} maç kontrol edildi (başlangıç tarihi {q.asOf} sonrası).{q.truncated ? " İlk 300 bulgu gösteriliyor." : ""}</p>

            <div className="grid-2" style={{ "--gap": "16px", alignItems: "start" }}>
              <div>
                <div className="row row--between row--wrap" style={{ marginBottom: 10 }}>
                  <h3 className="h3">Bulgular</h3>
                  <div className="select-wrap" style={{ width: 200 }}><select className="select" aria-label="Bulgu türü" value={filter} onChange={(e) => setFilter(e.target.value)}>{ISSUE_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                </div>
                {issues.length ? (
                  <div className="inset" style={{ maxHeight: 520, overflowY: "auto" }}>
                    {issues.map((issue, index) => (
                      <div key={`${issue.type}-${issue.matchId}-${index}`} className="issue">
                        <span className={`issue__dot issue__dot--${issue.severity}`} aria-hidden="true" />
                        <div style={{ minWidth: 0 }}>
                          <strong>{issue.title}</strong> <span className="subtle xs">· {issue.competition}</span>
                          <p>{issue.home} – {issue.away} · {formatDateTime(issue.kickoff)}</p>
                          <p>{issue.detail}</p>
                        </div>
                        <span className="code" title="Maç kimliği">{String(issue.matchId).replace("sportscore-", "")}</span>
                      </div>
                    ))}
                  </div>
                ) : <EmptyState icon="checkCircle" title="Bulgu yok">Bu kategoride incelenmesi gereken kayıt bulunmadı.</EmptyState>}
              </div>
              <div>
                <h3 className="h3" style={{ marginBottom: 10 }}>Elo listesinde eşleşmeyen takım adları</h3>
                {q.unknownTeams.length ? (
                  <div className="table-wrap"><table className="table table--compact">
                    <thead><tr><th>Sağlayıcı adı</th><th className="num">Maç</th><th>Örnek</th></tr></thead>
                    <tbody>{q.unknownTeams.map((team) => (
                      <tr key={team.name}><td className="strong" style={{ fontWeight: 600 }}>{team.name}</td><td className="num">{team.count}</td><td className="xs">{team.example.competition} · {String(team.example.kickoff).slice(0, 10)}</td></tr>
                    ))}</tbody>
                  </table></div>
                ) : <EmptyState icon="checkCircle" title="Tüm takımlar eşleşti">Sağlayıcıdan gelen tüm takım adları Elo başlangıç listesinde karşılık buldu.</EmptyState>}
                <p className="subtle xs" style={{ marginTop: 10 }}>Bu takımlar 1500 Elo ile başlar. Aynı kulübün farklı yazımıysa <span className="code">lib/football.js</span> içindeki eşleme listesine eklenmelidir; panel eşlemeyi otomatik değiştirmez.</p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
