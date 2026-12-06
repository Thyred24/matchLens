"use client";

import { useRef, useState } from "react";
import { useFootballStore } from "@/components/store";
import { Icon } from "@/components/ui/icons";
import { Alert, PageHead } from "@/components/ui";
import { PasswordInput } from "@/components/ui/password-input";

export default function SettingsPage() {
  const { fixtures, results, forecasts, hydrated, cloudEnabled, cloudStatus, adminAuthenticated, adminConfigured, signIn, signOut, replaceAll } = useFootballStore();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fileRef = useRef(null);
  const bundle = { fixtures, results, forecasts };
  const exportBackup = () => {
    const file = { app: "EloScout", version: 1, exportedAt: new Date().toISOString(), ...bundle };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `eloscout-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMessage("Yedek dosyası indirildi. Dosyayı güvenli bir yerde sakla.");
  };
  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error("Yedek dosyası 15 MB sınırını aşıyor.");
      const parsed = JSON.parse(await file.text());
      if (parsed.app !== "EloScout" || !Array.isArray(parsed.fixtures) || !Array.isArray(parsed.results) || !Array.isArray(parsed.forecasts)) throw new Error("Bu dosya geçerli bir EloScout yedeği değil.");
      if (!window.confirm(`${parsed.fixtures.length} fikstür, ${parsed.results.length} skor ve ${parsed.forecasts.length} tahmin aktarılacak. Mevcut kayıtların yerini alacak. Devam edilsin mi?`)) return;
      const result = await replaceAll(parsed);
      if (!result?.ok) throw new Error(result?.error || "Aktarım tamamlanamadı. Yönetici girişi ve veritabanı bağlantısını kontrol et.");
      setMessage("Yedek başarıyla aktarıldı.");
    } catch (error) {
      setMessage(error.message || "Yedek okunamadı.");
    } finally {
      setBusy(false);
    }
  };
  const login = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await signIn(password);
      setPassword("");
      setMessage("Yönetici girişi açıldı. Ortak kayıtları düzenleyebilirsin.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  };
  const positive = message.includes("başarıyla") || message.includes("indirildi") || message.includes("açıldı");

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow="Kayıtlar ve yedek"
        title="Veri"
        accent="yönetimi"
        description="Tarayıcı kayıtlarını yedekle, çevrim içi siteye aktar ve ortak kayıt durumunu gör."
        actions={<span className={`badge badge--dot ${cloudEnabled ? "badge--success" : "badge--warning"}`}>{cloudEnabled ? "Bulut bağlantısı" : "Yerel kayıt"}</span>}
        loading={!hydrated}
        stats={hydrated ? [
          { label: "Fikstür", value: fixtures.length, icon: "calendar" },
          { label: "Kaydedilmiş skor", value: results.length, icon: "checkCircle", tone: "brand" },
          { label: "Tahmin", value: forecasts.length, icon: "target" },
          { label: "Kayıt yeri", text: cloudEnabled ? "Bulut" : "Tarayıcı", icon: "database", hint: cloudEnabled ? "Supabase app_state" : "Bu cihaz" },
        ] : null}
      />

      <div className="settings-grid">
        <div className="stack stack-lg">
          <section className="card card--pad-lg reveal" style={{ "--i": 2 }} aria-labelledby="storage-title">
            <div className="panel-title">
              <span className="tile-icon"><Icon name="database" /></span>
              <div style={{ minWidth: 0 }}>
                <span className="eyebrow">Kayıt yeri</span>
                <h2 id="storage-title">{cloudEnabled ? "Çevrim içi ortak kayıt" : "Bu tarayıcı"}</h2>
                <p>{cloudStatus}</p>
              </div>
            </div>
            <div className="grid-3" style={{ "--gap": "12px" }}>
              {[["Fikstür", fixtures.length, "calendar"], ["Kaydedilmiş skor", results.length, "checkCircle"], ["Tahmin", forecasts.length, "target"]].map(([label, count, icon]) => (
                <div key={label} className="count-tile">
                  <span className="tile-icon tile-icon--ink"><Icon name={icon} /></span>
                  <div><small>{label}</small><strong>{hydrated ? count : "—"}</strong></div>
                </div>
              ))}
            </div>
            {!cloudEnabled && <div style={{ marginTop: 16 }}><Alert tone="warning">Bu adres yalnızca kendi tarayıcındaki verileri görüyor. Vercel ortam değişkenleri ve Supabase kurulunca aynı kayıtlar tüm cihazlarda kullanılabilir.</Alert></div>}
          </section>

          <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="backup-title">
            <div className="panel-title">
              <span className="tile-icon"><Icon name="download" /></span>
              <div style={{ minWidth: 0 }}>
                <span className="eyebrow">Yedek</span>
                <h2 id="backup-title">Yedekle ve aktar</h2>
                <p>Eski uygulamanın açık olduğu bilgisayarda bu sayfadan yedek indir; ardından çevrim içi sitede aynı dosyayı içeri aktar.</p>
              </div>
            </div>
            <div className="row row--wrap">
              <button type="button" className="btn btn--primary" onClick={exportBackup} disabled={!hydrated}><Icon name="download" /> Yedek dosyasını indir</button>
              <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={busy || !hydrated || (cloudEnabled && !adminAuthenticated)}>{busy ? <><span className="spinner" /> Aktarılıyor…</> : <><Icon name="upload" /> Yedek dosyasını içeri aktar</>}</button>
              <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={importBackup} />
            </div>
            {cloudEnabled && !adminAuthenticated && <p className="text-amber xs" style={{ marginTop: 12 }}>Buluta aktarım için önce yönetici girişi yap.</p>}
            {message && <div style={{ marginTop: 14 }}><Alert tone={positive ? "success" : "warning"}>{message}</Alert></div>}
          </section>
        </div>

        <div className="stack stack-lg">
          {cloudEnabled && (
            <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="admin-login-title">
              <div className="panel-title">
                <span className="tile-icon tile-icon--amber"><Icon name="key" /></span>
                <div style={{ minWidth: 0 }}>
                  <span className="eyebrow">Yetki</span>
                  <h2 id="admin-login-title">Yönetici girişi</h2>
                  <p>Çevrim içi fikstür, skor ve tahminleri değiştirme yetkisini açar. Yönetici rolündeki hesaplar bu yetkiye otomatik sahiptir.</p>
                </div>
                {adminAuthenticated && <span className="badge badge--success badge--dot">Yetki açık</span>}
              </div>
              {adminAuthenticated ? (
                <div className="row row--wrap">
                  <button type="button" className="btn" onClick={async () => { await signOut(); setMessage("Yönetici oturumu kapatıldı."); }}><Icon name="logout" /> Parola oturumunu kapat</button>
                </div>
              ) : (
                <form onSubmit={login} className="row row--wrap row--top" style={{ "--gap": "12px", alignItems: "flex-end" }}>
                  <div className="field" style={{ flex: "1 1 240px" }}>
                    <label htmlFor="admin-password">Yönetici parolası</label>
                    <PasswordInput id="admin-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sunucu ayarlarında belirlenen parola" />
                  </div>
                  <button type="submit" className="btn btn--primary" disabled={busy || !adminConfigured}>{busy ? <><span className="spinner" /> Kontrol ediliyor…</> : "Giriş yap"}</button>
                </form>
              )}
              {!adminConfigured && !adminAuthenticated && <div style={{ marginTop: 12 }}><Alert tone="warning">Sunucu ayarları henüz tamamlanmadı; parola ile yönetici girişi kullanılamıyor.</Alert></div>}
            </section>
          )}

          <section className="card card--pad-lg reveal" style={{ "--i": 4 }} aria-labelledby="move-title">
            <div className="panel-title">
              <span className="tile-icon tile-icon--ink"><Icon name="info" /></span>
              <div style={{ minWidth: 0 }}>
                <span className="eyebrow">Rehber</span>
                <h2 id="move-title">Kayıtları kaybetmemek için</h2>
              </div>
            </div>
            <ol className="steps-list">
              <li><span>Eski <span className="code">127.0.0.1:8765</span> adresindeki veriler otomatik silinmez; önce oradan <b>yedek indir</b>.</span></li>
              <li><span>Çevrim içi sitede gerekiyorsa <b>yönetici girişi</b> yap.</span></li>
              <li><span>Aynı dosyayı <b>içeri aktar</b>. İçeri aktarma mevcut çevrim içi kayıtların yerini alır.</span></li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
