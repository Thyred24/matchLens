"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";
import { Alert, PageHead } from "@/components/ui";
import { PasswordInput, StrengthMeter } from "@/components/ui/password-input";
import { LanguageSwitcher, useI18n } from "@/components/i18n";
import { ExtraBadges, PlanBadge, PremiumGate, useMembership } from "@/components/membership";
import { TeamPicker, useCompetitionNames } from "@/components/favorite-team";
import { TeamCrest } from "@/components/team-crest";

function Preferences() {
  const m = useMembership();
  const { t, message } = useI18n();
  const leagues = useCompetitionNames();
  const [editingFav, setEditingFav] = useState(false);
  const [addingTeam, setAddingTeam] = useState(false);
  const [msg, setMsg] = useState(null);
  const save = async (patch, ok) => {
    setMsg(null);
    const r = await m.savePreferences(patch);
    setMsg(r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.error ? message(r.error) : t(r.fallback) });
  };
  if (!m.isPremium) return <PremiumGate title={t("account.prefsGateTitle")}>{t("account.prefsGateText")}</PremiumGate>;
  return (
    <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }} id="takip">
      <section className="card card--pad-lg reveal" aria-labelledby="fav-title-acc">
        <div className="panel-title">
          <span className="tile-icon"><Icon name="heart" /></span>
          <div><span className="eyebrow">{t("account.favEyebrow")}</span><h2 id="fav-title-acc">{t("account.favTitle")}</h2><p>{t("account.favText")}</p></div>
        </div>
        {m.favoriteTeam && !editingFav ? (
          <div className="fav-current">
            <TeamCrest name={m.favoriteTeam} size={44} appearance="tile" />
            <strong>{m.favoriteTeam}</strong>
            <button type="button" className="btn btn--sm" onClick={() => setEditingFav(true)}>{t("account.change")}</button>
          </div>
        ) : (
          <TeamPicker value={m.favoriteTeam || ""} id="acc-fav" onChange={async (team) => { await save({ favoriteTeam: team }, t("account.teamSaved", { team })); setEditingFav(false); }} />
        )}
        <label className="switch-row">
          <input type="checkbox" checked={Boolean(m.notifyMatchDay)} onChange={(e) => save({ notifyMatchDay: e.target.checked }, e.target.checked ? t("account.mailOn") : t("account.mailOff"))} />
          <span>{t("account.sendMail")}</span>
        </label>
        {m.favoriteTeam && <button type="button" className="btn btn--ghost btn--sm" onClick={() => save({ favoriteTeam: null }, t("account.teamRemoved"))}>{t("account.removeTeam")}</button>}
      </section>

      <section className="card card--pad-lg reveal" aria-labelledby="follow-title-acc">
        <div className="panel-title">
          <span className="tile-icon tile-icon--ink"><Icon name="bookmark" /></span>
          <div><span className="eyebrow">{t("account.followEyebrow")}</span><h2 id="follow-title-acc">{t("account.followTitle")}</h2><p>{t("account.followText")}</p></div>
        </div>
        <span className="field-label">{t("account.teams")}</span>
        <div className="row row--wrap" style={{ "--gap": "6px", margin: "6px 0 10px" }}>
          {(m.followTeams || []).map((team) => <span key={team} className="team-chip"><TeamCrest name={team} size={20} appearance="tile" />{team}<button type="button" aria-label={t("account.unfollow", { team })} onClick={() => save({ followTeams: m.followTeams.filter((x) => x !== team) }, t("account.removedFromList", { team }))}><Icon name="close" /></button></span>)}
          <button type="button" className="btn btn--sm" onClick={() => setAddingTeam((v) => !v)}><Icon name="plus" /> {t("account.addTeam")}</button>
        </div>
        {addingTeam && <div style={{ marginBottom: 12 }}><TeamPicker value="" exclude={m.followTeams || []} id="acc-follow" onChange={async (team) => { await save({ followTeams: [...(m.followTeams || []), team] }, t("account.following", { name: team })); setAddingTeam(false); }} /></div>}
        <span className="field-label">{t("account.leagues")}</span>
        <div className="row row--wrap" style={{ "--gap": "6px", marginTop: 6 }}>
          {leagues.map((l) => { const on = (m.followLeagues || []).includes(l); return <button key={l} type="button" className="chip" aria-pressed={on} onClick={() => save({ followLeagues: on ? m.followLeagues.filter((x) => x !== l) : [...(m.followLeagues || []), l] }, on ? t("account.unfollowed", { name: l }) : t("account.following", { name: l }))}>{on && <Icon name="check" />}{l}</button>; })}
        </div>
      </section>
      {msg && <div style={{ gridColumn: "1 / -1" }}><Alert tone={msg.tone}>{msg.text}</Alert></div>}
    </div>
  );
}

async function send(url, method, body) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "İşlem tamamlanamadı.");
  return payload;
}

export function AccountPanel({ user }) {
  const router = useRouter();
  const { membership } = useMembership();
  const { t, fmt } = useI18n();
  const [name, setName] = useState(user.name);
  const [profile, setProfile] = useState({ busy: false, message: "", tone: "success" });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwState, setPwState] = useState({ busy: false, message: "", tone: "success" });

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfile({ busy: true, message: "", tone: "success" });
    try {
      await send("/api/auth/account", "PATCH", { name });
      setProfile({ busy: false, message: t("account.profileUpdated"), tone: "success" });
      router.refresh();
    } catch (error) {
      setProfile({ busy: false, message: error.message, tone: "danger" });
    }
  };
  const changePassword = async (event) => {
    event.preventDefault();
    if (pw.next !== pw.confirm) { setPwState({ busy: false, message: t("account.pwMismatch"), tone: "danger" }); return; }
    setPwState({ busy: true, message: "", tone: "success" });
    try {
      await send("/api/auth/password", "POST", { currentPassword: pw.current, newPassword: pw.next });
      setPw({ current: "", next: "", confirm: "" });
      setPwState({ busy: false, message: t("account.pwChanged"), tone: "success" });
    } catch (error) {
      setPwState({ busy: false, message: error.message, tone: "danger" });
    }
  };
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.assign("/");
  };

  const initialsText = String(user.name || "?").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toLocaleUpperCase("tr");

  return (
    <div className="stack stack-lg">
      <PageHead eyebrow={t("account.eyebrow")} title={t("account.title")} description={t("account.description")} actions={<button type="button" className="btn btn--danger" onClick={logout}><Icon name="logout" /> {t("account.logout")}</button>} />

      <section className="profile-card reveal" style={{ "--i": 1 }} aria-labelledby="profile-title">
        <div className="profile-head">
          <span className="avatar avatar--lg" aria-hidden="true">{initialsText}</span>
          <div style={{ minWidth: 0 }}>
            <h2 id="profile-title" className="truncate">{user.name}</h2>
            <div className="row row--wrap" style={{ "--gap": "8px", marginTop: 8 }}>
              <PlanBadge membership={membership} />
              <ExtraBadges badges={membership?.extraBadges} />
            </div>
          </div>
          {user.role === "admin" && <NextLink href="/admin" className="btn btn--light" style={{ marginLeft: "auto" }}><Icon name="shield" /> {t("account.adminPanel")}</NextLink>}
        </div>
        <div className="profile-facts">
          <div><span>{t("account.email")}</span><strong>{user.email}</strong></div>
          <div><span>{t("account.created")}</span><strong>{fmt.dateTime(user.createdAt)}</strong></div>
          <div><span>{t("account.lastLogin")}</span><strong>{user.lastLoginAt ? `${fmt.dateTime(user.lastLoginAt)} · ${fmt.relative(user.lastLoginAt)}` : "—"}</strong></div>
        </div>
        <div className="plan-strip">
          <div>
            <span>{t("account.membership")}</span>
            <strong>{membership?.isAdmin ? t("account.adminAll") : membership?.tier === "premium" ? (membership.trial ? t("account.trialLeft", { days: membership.daysLeft }) : membership.expiresAt ? t("account.premiumUntil", { date: fmt.dateTime(membership.expiresAt, { day: "numeric", month: "long", year: "numeric" }) }) : t("account.premiumForever")) : t("account.freePlan")}</strong>
          </div>
          {!membership?.isAdmin && <NextLink href="/premium" className="btn btn--light btn--sm"><Icon name="sparkles" /> {membership?.tier === "premium" && !membership.trial ? t("account.myPlan") : t("account.goPremium")}</NextLink>}
        </div>
      </section>

      <Preferences />

      <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
        <div className="stack stack-lg">
          <section className="card card--pad-lg reveal" style={{ "--i": 2 }} aria-labelledby="profile-form-title">
            <div className="panel-title">
              <span className="tile-icon"><Icon name="user" /></span>
              <div><span className="eyebrow">{t("account.profileEyebrow")}</span><h2 id="profile-form-title">{t("account.profileTitle")}</h2><p>{t("account.profileText")}</p></div>
            </div>
            <form className="stack" onSubmit={saveProfile}>
              <div className="field">
                <label htmlFor="acc-name">{t("account.name")}</label>
                <input id="acc-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required autoComplete="name" />
              </div>
              <div className="field">
                <label htmlFor="acc-email">{t("account.email")}</label>
                <input id="acc-email" className="input" value={user.email} readOnly aria-describedby="acc-email-hint" />
                <span id="acc-email-hint" className="field__hint">{t("account.emailHint")}</span>
              </div>
              {profile.message && <Alert tone={profile.tone}>{profile.message}</Alert>}
              <div className="row row--end"><button type="submit" className="btn btn--primary" disabled={profile.busy || name.trim() === user.name}>{profile.busy ? <><span className="spinner" /> {t("common.saving")}</> : t("account.saveChanges")}</button></div>
            </form>
          </section>

          <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="lang-title">
            <div className="panel-title">
              <span className="tile-icon"><Icon name="globe" /></span>
              <div><span className="eyebrow">{t("account.langEyebrow")}</span><h2 id="lang-title">{t("account.langTitle")}</h2><p>{t("account.langText")}</p></div>
            </div>
            <LanguageSwitcher />
          </section>

          <section className="card card--pad-lg reveal" style={{ "--i": 4 }} aria-labelledby="session-title">
            <div className="panel-title">
              <span className="tile-icon tile-icon--ink"><Icon name="lock" /></span>
              <div><span className="eyebrow">{t("account.privacyEyebrow")}</span><h2 id="session-title">{t("account.storedTitle")}</h2></div>
            </div>
            <dl className="kv">
              <dt>{t("account.storedTitle")}</dt><dd>{t("account.storedText")}</dd>
              <dt>{t("account.password")}</dt><dd>{t("account.passwordText")}</dd>
            </dl>
          </section>
        </div>

        <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="password-title">
          <div className="panel-title">
            <span className="tile-icon tile-icon--amber"><Icon name="key" /></span>
            <div><span className="eyebrow">{t("account.securityEyebrow")}</span><h2 id="password-title">{t("account.pwTitle")}</h2><p>{t("account.pwText")}</p></div>
          </div>
          <form className="stack" onSubmit={changePassword}>
            <div className="field"><label htmlFor="pw-current">{t("account.currentPw")}</label><PasswordInput id="pw-current" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div className="field"><label htmlFor="pw-next">{t("account.newPw")}</label><PasswordInput id="pw-next" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /><StrengthMeter password={pw.next} /></div>
            <div className="field"><label htmlFor="pw-confirm">{t("account.newPwConfirm")}</label><PasswordInput id="pw-confirm" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" invalid={Boolean(pw.confirm && pw.confirm !== pw.next)} /></div>
            {pwState.message && <Alert tone={pwState.tone}>{pwState.message}</Alert>}
            <div className="row row--end"><button type="submit" className="btn btn--primary" disabled={pwState.busy}>{pwState.busy ? <><span className="spinner" /> {t("account.updating")}</> : <><Icon name="lock" /> {t("account.updatePw")}</>}</button></div>
          </form>
        </section>
      </div>
    </div>
  );
}
