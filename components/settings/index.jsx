"use client";

import { useRef, useState } from "react";
import { useFootballStore } from "@/components/store";
import { Icon } from "@/components/ui/icons";
import { Alert, PageHead } from "@/components/ui";
import { PasswordInput } from "@/components/ui/password-input";
import { useI18n } from "@/components/i18n";

export default function SettingsPage() {
  const { fixtures, results, forecasts, hydrated, cloudEnabled, cloudStatus, adminAuthenticated, adminConfigured, signIn, signOut, replaceAll } = useFootballStore();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: "", ok: false });
  const { t, rich, message: localize } = useI18n();
  const say = (text, ok = false) => setMessage({ text, ok });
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
    say(t("admin.backupDownloaded"), true);
  };
  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    say("");
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error(t("admin.backupTooBig"));
      const parsed = JSON.parse(await file.text());
      if (parsed.app !== "EloScout" || !Array.isArray(parsed.fixtures) || !Array.isArray(parsed.results) || !Array.isArray(parsed.forecasts)) throw new Error(t("admin.backupInvalid"));
      if (!window.confirm(t("admin.backupConfirm", { f: parsed.fixtures.length, r: parsed.results.length, p: parsed.forecasts.length }))) return;
      const result = await replaceAll(parsed);
      if (!result?.ok) throw new Error(result?.error ? localize(result.error) : t("admin.importFailed"));
      say(t("admin.importOk"), true);
    } catch (error) {
      say(error.message ? localize(error.message) : t("admin.backupUnreadable"));
    } finally {
      setBusy(false);
    }
  };
  const login = async (event) => {
    event.preventDefault();
    setBusy(true);
    say("");
    try {
      await signIn(password);
      setPassword("");
      say(t("admin.adminSignedIn"), true);
    } catch (error) {
      say(localize(error.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow={t("admin.setEyebrow")}
        title={t("admin.setTitle")}
        accent={t("admin.setAccent")}
        description={t("admin.setDesc")}
        actions={<span className={`badge badge--dot ${cloudEnabled ? "badge--success" : "badge--warning"}`}>{cloudEnabled ? t("admin.cloudConnection") : t("admin.localStore")}</span>}
        loading={!hydrated}
        stats={hydrated ? [
          { label: t("admin.fixtures"), value: fixtures.length, icon: "calendar" },
          { label: t("admin.savedScores"), value: results.length, icon: "checkCircle", tone: "brand" },
          { label: t("admin.predictions"), value: forecasts.length, icon: "target" },
          { label: t("admin.storeWhere"), text: cloudEnabled ? t("admin.cloud") : t("admin.browser"), icon: "database", hint: cloudEnabled ? "Supabase app_state" : t("admin.thisDevice") },
        ] : null}
      />

      <div className="settings-grid">
        <div className="stack stack-lg">
          <section className="card card--pad-lg reveal" style={{ "--i": 2 }} aria-labelledby="storage-title">
            <div className="panel-title">
              <span className="tile-icon"><Icon name="database" /></span>
              <div style={{ minWidth: 0 }}>
                <span className="eyebrow">{t("admin.storeWhere")}</span>
                <h2 id="storage-title">{cloudEnabled ? t("admin.onlineShared") : t("admin.thisBrowser")}</h2>
                <p>{localize(cloudStatus)}</p>
              </div>
            </div>
            <div className="grid-3" style={{ "--gap": "12px" }}>
              {[[t("admin.fixtures"), fixtures.length, "calendar"], [t("admin.savedScores"), results.length, "checkCircle"], [t("admin.predictions"), forecasts.length, "target"]].map(([label, count, icon]) => (
                <div key={label} className="count-tile">
                  <span className="tile-icon tile-icon--ink"><Icon name={icon} /></span>
                  <div><small>{label}</small><strong>{hydrated ? count : "—"}</strong></div>
                </div>
              ))}
            </div>
            {!cloudEnabled && <div style={{ marginTop: 16 }}><Alert tone="warning">{t("admin.localWarning")}</Alert></div>}
          </section>

          <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="backup-title">
            <div className="panel-title">
              <span className="tile-icon"><Icon name="download" /></span>
              <div style={{ minWidth: 0 }}>
                <span className="eyebrow">{t("admin.backup")}</span>
                <h2 id="backup-title">{t("admin.backupTitle2")}</h2>
                <p>{t("admin.backupText2")}</p>
              </div>
            </div>
            <div className="row row--wrap">
              <button type="button" className="btn btn--primary" onClick={exportBackup} disabled={!hydrated}><Icon name="download" /> {t("admin.downloadBackup")}</button>
              <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={busy || !hydrated || (cloudEnabled && !adminAuthenticated)}>{busy ? <><span className="spinner" /> {t("admin.importing")}</> : <><Icon name="upload" /> {t("admin.importBackup")}</>}</button>
              <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={importBackup} />
            </div>
            {cloudEnabled && !adminAuthenticated && <p className="text-amber xs" style={{ marginTop: 12 }}>{t("admin.cloudNeedsAdmin")}</p>}
            {message.text && <div style={{ marginTop: 14 }}><Alert tone={message.ok ? "success" : "warning"}>{message.text}</Alert></div>}
          </section>
        </div>

        <div className="stack stack-lg">
          {cloudEnabled && (
            <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="admin-login-title">
              <div className="panel-title">
                <span className="tile-icon tile-icon--amber"><Icon name="key" /></span>
                <div style={{ minWidth: 0 }}>
                  <span className="eyebrow">{t("admin.authEyebrow")}</span>
                  <h2 id="admin-login-title">{t("admin.adminLogin")}</h2>
                  <p>{t("admin.adminLoginText")}</p>
                </div>
                {adminAuthenticated && <span className="badge badge--success badge--dot">{t("admin.accessOn")}</span>}
              </div>
              {adminAuthenticated ? (
                <div className="row row--wrap">
                  <button type="button" className="btn" onClick={async () => { await signOut(); say(t("admin.adminSignedOut"), true); }}><Icon name="logout" /> {t("admin.closePwSession")}</button>
                </div>
              ) : (
                <form onSubmit={login} className="row row--wrap row--top" style={{ "--gap": "12px", alignItems: "flex-end" }}>
                  <div className="field" style={{ flex: "1 1 240px" }}>
                    <label htmlFor="admin-password">{t("admin.adminPassword")}</label>
                    <PasswordInput id="admin-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("admin.adminPasswordPlaceholder")} />
                  </div>
                  <button type="submit" className="btn btn--primary" disabled={busy || !adminConfigured}>{busy ? <><span className="spinner" /> {t("admin.checkingPw")}</> : t("admin.signIn")}</button>
                </form>
              )}
              {!adminConfigured && !adminAuthenticated && <div style={{ marginTop: 12 }}><Alert tone="warning">{t("admin.serverNotReady")}</Alert></div>}
            </section>
          )}

          <section className="card card--pad-lg reveal" style={{ "--i": 4 }} aria-labelledby="move-title">
            <div className="panel-title">
              <span className="tile-icon tile-icon--ink"><Icon name="info" /></span>
              <div style={{ minWidth: 0 }}>
                <span className="eyebrow">{t("admin.guide")}</span>
                <h2 id="move-title">{t("admin.guideTitle")}</h2>
              </div>
            </div>
            <ol className="steps-list">
              {["admin.guide1", "admin.guide2", "admin.guide3"].map((key) => <li key={key}><span>{rich(key, { code: (x) => <span className="code">{x}</span>, b: (x) => <b>{x}</b> })}</span></li>)}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
