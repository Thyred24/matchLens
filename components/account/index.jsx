"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";
import { Alert, PageHead } from "@/components/ui";
import { PasswordInput, StrengthMeter } from "@/components/ui/password-input";
import { formatDateTime, relativeTime } from "@/lib/ui-format";
import { ExtraBadges, PlanBadge, PremiumGate, useMembership } from "@/components/membership";
import { TeamPicker, useCompetitionNames } from "@/components/favorite-team";
import { TeamCrest } from "@/components/team-crest";

function Preferences() {
  const m = useMembership();
  const leagues = useCompetitionNames();
  const [editingFav, setEditingFav] = useState(false);
  const [addingTeam, setAddingTeam] = useState(false);
  const [msg, setMsg] = useState(null);
  const save = async (patch, ok) => {
    setMsg(null);
    const r = await m.savePreferences(patch);
    setMsg(r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.error });
  };
  if (!m.isPremium) return <PremiumGate title="Takip listeleri ve maç günü e-postası Premium'da">Premium ile tuttuğun takımı seçip maç günü e-posta daveti alabilir, takım ve lig takip listesi oluşturabilirsin.</PremiumGate>;
  return (
    <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }} id="takip">
      <section className="card card--pad-lg reveal" aria-labelledby="fav-title-acc">
        <div className="panel-title">
          <span className="tile-icon"><Icon name="heart" /></span>
          <div><span className="eyebrow">Maç öncesi bildirim</span><h2 id="fav-title-acc">Tuttuğum takım</h2><p>Takımının maç günü sabah e-posta ile maç analizine davet edilirsin. Yalnızca 1 takım seçilebilir.</p></div>
        </div>
        {m.favoriteTeam && !editingFav ? (
          <div className="fav-current">
            <TeamCrest name={m.favoriteTeam} size={44} appearance="tile" />
            <strong>{m.favoriteTeam}</strong>
            <button type="button" className="btn btn--sm" onClick={() => setEditingFav(true)}>Değiştir</button>
          </div>
        ) : (
          <TeamPicker value={m.favoriteTeam || ""} id="acc-fav" onChange={async (team) => { await save({ favoriteTeam: team }, `${team} kaydedildi.`); setEditingFav(false); }} />
        )}
        <label className="switch-row">
          <input type="checkbox" checked={Boolean(m.notifyMatchDay)} onChange={(e) => save({ notifyMatchDay: e.target.checked }, e.target.checked ? "Maç günü e-postaları açıldı." : "Maç günü e-postaları kapatıldı.")} />
          <span>Maç günü e-postası gönder</span>
        </label>
        {m.favoriteTeam && <button type="button" className="btn btn--ghost btn--sm" onClick={() => save({ favoriteTeam: null }, "Takım seçimi kaldırıldı.")}>Takım seçimini kaldır</button>}
      </section>

      <section className="card card--pad-lg reveal" aria-labelledby="follow-title-acc">
        <div className="panel-title">
          <span className="tile-icon tile-icon--ink"><Icon name="bookmark" /></span>
          <div><span className="eyebrow">Takip listeleri</span><h2 id="follow-title-acc">Takım ve ligler</h2><p>Takip ettiklerinin maçları Dashboard'da “Takip listem” bölümünde toplanır.</p></div>
        </div>
        <span className="field-label">Takımlar</span>
        <div className="row row--wrap" style={{ "--gap": "6px", margin: "6px 0 10px" }}>
          {(m.followTeams || []).map((t) => <span key={t} className="team-chip"><TeamCrest name={t} size={20} appearance="tile" />{t}<button type="button" aria-label={`${t} takibini bırak`} onClick={() => save({ followTeams: m.followTeams.filter((x) => x !== t) }, `${t} listeden çıkarıldı.`)}><Icon name="close" /></button></span>)}
          <button type="button" className="btn btn--sm" onClick={() => setAddingTeam((v) => !v)}><Icon name="plus" /> Takım ekle</button>
        </div>
        {addingTeam && <div style={{ marginBottom: 12 }}><TeamPicker value="" exclude={m.followTeams || []} id="acc-follow" onChange={async (t) => { await save({ followTeams: [...(m.followTeams || []), t] }, `${t} takip ediliyor.`); setAddingTeam(false); }} /></div>}
        <span className="field-label">Ligler</span>
        <div className="row row--wrap" style={{ "--gap": "6px", marginTop: 6 }}>
          {leagues.map((l) => { const on = (m.followLeagues || []).includes(l); return <button key={l} type="button" className="chip" aria-pressed={on} onClick={() => save({ followLeagues: on ? m.followLeagues.filter((x) => x !== l) : [...(m.followLeagues || []), l] }, on ? `${l} takibi bırakıldı.` : `${l} takip ediliyor.`)}>{on && <Icon name="check" />}{l}</button>; })}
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
  const [name, setName] = useState(user.name);
  const [profile, setProfile] = useState({ busy: false, message: "", tone: "success" });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwState, setPwState] = useState({ busy: false, message: "", tone: "success" });

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfile({ busy: true, message: "", tone: "success" });
    try {
      await send("/api/auth/account", "PATCH", { name });
      setProfile({ busy: false, message: "Profil bilgileriniz güncellendi.", tone: "success" });
      router.refresh();
    } catch (error) {
      setProfile({ busy: false, message: error.message, tone: "danger" });
    }
  };
  const changePassword = async (event) => {
    event.preventDefault();
    if (pw.next !== pw.confirm) { setPwState({ busy: false, message: "Yeni parolalar eşleşmiyor.", tone: "danger" }); return; }
    setPwState({ busy: true, message: "", tone: "success" });
    try {
      await send("/api/auth/password", "POST", { currentPassword: pw.current, newPassword: pw.next });
      setPw({ current: "", next: "", confirm: "" });
      setPwState({ busy: false, message: "Parolanız değiştirildi. Diğer cihazlardaki oturumlar kapatıldı.", tone: "success" });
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
      <PageHead eyebrow="Hesap" title="Hesabım" description="Profil bilgilerinizi, parolanızı ve oturumunuzu yönetin." actions={<button type="button" className="btn btn--danger" onClick={logout}><Icon name="logout" /> Çıkış yap</button>} />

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
          {user.role === "admin" && <NextLink href="/admin" className="btn btn--light" style={{ marginLeft: "auto" }}><Icon name="shield" /> Yönetim paneli</NextLink>}
        </div>
        <div className="profile-facts">
          <div><span>E-posta</span><strong>{user.email}</strong></div>
          <div><span>Hesap oluşturma</span><strong>{formatDateTime(user.createdAt)}</strong></div>
          <div><span>Son giriş</span><strong>{user.lastLoginAt ? `${formatDateTime(user.lastLoginAt)} · ${relativeTime(user.lastLoginAt)}` : "—"}</strong></div>
        </div>
        <div className="plan-strip">
          <div>
            <span>Üyelik</span>
            <strong>{membership?.isAdmin ? "Yönetici · tüm özellikler" : membership?.tier === "premium" ? (membership.trial ? `Premium deneme · ${membership.daysLeft} gün kaldı` : membership.expiresAt ? `Premium · ${formatDateTime(membership.expiresAt, { day: "numeric", month: "long", year: "numeric" })} tarihine kadar` : "Premium · süresiz") : "Ücretsiz plan"}</strong>
          </div>
          {!membership?.isAdmin && <NextLink href="/premium" className="btn btn--light btn--sm"><Icon name="sparkles" /> {membership?.tier === "premium" && !membership.trial ? "Planım" : "Premium'a geç"}</NextLink>}
        </div>
      </section>

      <Preferences />

      <div className="grid-2" style={{ "--gap": "18px", alignItems: "start" }}>
        <div className="stack stack-lg">
          <section className="card card--pad-lg reveal" style={{ "--i": 2 }} aria-labelledby="profile-form-title">
            <div className="panel-title">
              <span className="tile-icon"><Icon name="user" /></span>
              <div><span className="eyebrow">Profil</span><h2 id="profile-form-title">Kişisel bilgiler</h2><p>Görünen adınız uygulama genelinde kullanılır.</p></div>
            </div>
            <form className="stack" onSubmit={saveProfile}>
              <div className="field">
                <label htmlFor="acc-name">Ad soyad</label>
                <input id="acc-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required autoComplete="name" />
              </div>
              <div className="field">
                <label htmlFor="acc-email">E-posta</label>
                <input id="acc-email" className="input" value={user.email} readOnly aria-describedby="acc-email-hint" />
                <span id="acc-email-hint" className="field__hint">E-posta adresi giriş kimliğinizdir; değiştirmek için yöneticiyle iletişime geçin.</span>
              </div>
              {profile.message && <Alert tone={profile.tone}>{profile.message}</Alert>}
              <div className="row row--end"><button type="submit" className="btn btn--primary" disabled={profile.busy || name.trim() === user.name}>{profile.busy ? <><span className="spinner" /> Kaydediliyor…</> : "Değişiklikleri kaydet"}</button></div>
            </form>
          </section>

          <section className="card card--pad-lg reveal" style={{ "--i": 4 }} aria-labelledby="session-title">
            <div className="panel-title">
              <span className="tile-icon tile-icon--ink"><Icon name="lock" /></span>
              <div><span className="eyebrow">Gizlilik</span><h2 id="session-title">Saklanan bilgiler</h2></div>
            </div>
            <dl className="kv">
              <dt>Saklanan bilgiler</dt><dd>Ad, e-posta, parola özeti (geri çözülemez), rol ve oturum zamanları.</dd>
              <dt>Parola</dt><dd>Yalnızca tek yönlü özet olarak tutulur; kimse parolanızı göremez.</dd>
            </dl>
          </section>
        </div>

        <section className="card card--pad-lg reveal" style={{ "--i": 3 }} aria-labelledby="password-title">
          <div className="panel-title">
            <span className="tile-icon tile-icon--amber"><Icon name="key" /></span>
            <div><span className="eyebrow">Güvenlik</span><h2 id="password-title">Parolayı değiştir</h2><p>Parolanız değiştiğinde bu cihaz dışındaki tüm oturumlar kapatılır.</p></div>
          </div>
          <form className="stack" onSubmit={changePassword}>
            <div className="field"><label htmlFor="pw-current">Mevcut parola</label><PasswordInput id="pw-current" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div className="field"><label htmlFor="pw-next">Yeni parola</label><PasswordInput id="pw-next" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /><StrengthMeter password={pw.next} /></div>
            <div className="field"><label htmlFor="pw-confirm">Yeni parola (tekrar)</label><PasswordInput id="pw-confirm" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" invalid={Boolean(pw.confirm && pw.confirm !== pw.next)} /></div>
            {pwState.message && <Alert tone={pwState.tone}>{pwState.message}</Alert>}
            <div className="row row--end"><button type="submit" className="btn btn--primary" disabled={pwState.busy}>{pwState.busy ? <><span className="spinner" /> Güncelleniyor…</> : <><Icon name="lock" /> Parolayı güncelle</>}</button></div>
          </form>
        </section>
      </div>
    </div>
  );
}
