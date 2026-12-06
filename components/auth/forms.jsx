"use client";

import NextLink from "next/link";
import { useState } from "react";
import { Alert } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { PasswordInput, StrengthMeter } from "@/components/ui/password-input";

async function postJson(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(payload.error || "İşlem tamamlanamadı."); error.code = payload.code; throw error; }
  return payload;
}

function Submit({ busy, children, busyLabel }) {
  return <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>{busy ? <><span className="spinner" /> {busyLabel}</> : children}</button>;
}

export function LoginForm({ next, notice }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [state, setState] = useState({ busy: false, error: "", code: "" });
  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, error: "", code: "" });
    try {
      await postJson("/api/auth/login", { email, password, remember });
      window.location.assign(next);
    } catch (error) {
      setState({ busy: false, error: error.message, code: error.code || "" });
    }
  };
  return (
    <div className="auth-card">
      <span className="eyebrow">Tekrar hoş geldiniz</span>
      <h1 style={{ marginTop: 10 }}>Giriş yapın</h1>
      <p>Analizlere ve kayıtlı tahminlerinize devam edin.</p>
      <form onSubmit={submit} noValidate>
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <div className="field">
          <label htmlFor="login-email">E-posta</label>
          <div className="input-icon"><Icon name="mail" /><input id="login-email" className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required aria-invalid={state.code === "credentials" ? "true" : undefined} placeholder="ornek@eposta.com" /></div>
        </div>
        <div className="field">
          <div className="row row--between"><label htmlFor="login-password" className="field-label">Parola</label><NextLink href="/forgot-password" className="link xs">Parolamı unuttum</NextLink></div>
          <PasswordInput id="login-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={state.code === "credentials"} />
        </div>
        <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Bu cihazda 30 gün oturumum açık kalsın</label>
        {state.error && <Alert tone={state.code === "setup" || state.code === "config" ? "warning" : "danger"}>{state.error}</Alert>}
        <Submit busy={state.busy} busyLabel="Giriş yapılıyor…">Giriş yap <Icon name="arrowRight" /></Submit>
      </form>
      <p className="auth-switch">Hesabınız yok mu? <NextLink href={`/register${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`} className="link">Ücretsiz hesap oluşturun</NextLink></p>
    </div>
  );
}

export function RegisterForm({ next, open, plan: initialPlan = "free" }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", acceptTerms: false, plan: initialPlan === "premium" ? "premium" : "free" });
  const [state, setState] = useState({ busy: false, error: "", code: "" });
  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.type === "checkbox" ? event.target.checked : event.target.value }));
  const mismatch = form.confirm && form.confirm !== form.password;
  const submit = async (event) => {
    event.preventDefault();
    if (form.password !== form.confirm) { setState({ busy: false, error: "Parolalar eşleşmiyor.", code: "confirm" }); return; }
    setState({ busy: true, error: "", code: "" });
    try {
      await postJson("/api/auth/register", form);
      window.location.assign(next);
    } catch (error) {
      setState({ busy: false, error: error.message, code: error.code || "" });
    }
  };
  if (!open) {
    return (
      <div className="auth-card">
        <h1>Kayıtlar şu anda kapalı</h1>
        <p>Yeni hesap oluşturma yönetici tarafından geçici olarak kapatıldı. Hesabınız varsa giriş yapabilirsiniz.</p>
        <div style={{ marginTop: 24 }}><NextLink href="/login" className="btn btn--primary btn--lg btn--block">Giriş yap</NextLink></div>
      </div>
    );
  }
  return (
    <div className="auth-card">
      <span className="eyebrow">Yeni hesap · ilk 7 gün Premium</span>
      <h1 style={{ marginTop: 10 }}>MatchLens'e katılın</h1>
      <p>Her yeni hesap 7 gün boyunca tüm Premium özelliklerini ücretsiz kullanır. Sonrasında seçtiğiniz plana göre devam edersiniz.</p>
      <form onSubmit={submit} noValidate>
        <fieldset className="plan-choice">
          <legend>Plan</legend>
          <label className={`plan-choice__opt${form.plan === "free" ? " is-on" : ""}`}>
            <input type="radio" name="plan" value="free" checked={form.plan === "free"} onChange={set("plan")} />
            <span><b>Üye · Ücretsiz</b><small>Elo, günde 3 Süper Lig analizi, performans özeti</small></span>
          </label>
          <label className={`plan-choice__opt${form.plan === "premium" ? " is-on" : ""}`}>
            <input type="radio" name="plan" value="premium" checked={form.plan === "premium"} onChange={set("plan")} />
            <span><b>Premium · 99 TL/ay</b><small>Tüm ligler, ısı haritası, takip, kişisel tahminler</small></span>
          </label>
          {form.plan === "premium" && <p className="plan-choice__note">Çevrim içi ödeme henüz bağlı değil: Premium talebiniz kaydedilir; ödeme sonrası yönetici onayıyla Premium devam eder. Deneme süresince tüm özellikler açıktır.</p>}
        </fieldset>
        <div className="field">
          <label htmlFor="reg-name">Ad soyad</label>
          <div className="input-icon"><Icon name="user" /><input id="reg-name" className="input" autoComplete="name" value={form.name} onChange={set("name")} required minLength={2} maxLength={60} aria-invalid={state.code === "name" ? "true" : undefined} placeholder="Adınız ve soyadınız" /></div>
        </div>
        <div className="field">
          <label htmlFor="reg-email">E-posta</label>
          <div className="input-icon"><Icon name="mail" /><input id="reg-email" className="input" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set("email")} required aria-invalid={["email", "duplicate"].includes(state.code) ? "true" : undefined} placeholder="ornek@eposta.com" /></div>
        </div>
        <div className="field">
          <label htmlFor="reg-password">Parola</label>
          <PasswordInput id="reg-password" value={form.password} onChange={set("password")} autoComplete="new-password" invalid={state.code === "password"} describedBy="reg-strength" />
          <div id="reg-strength"><StrengthMeter password={form.password} /></div>
        </div>
        <div className="field">
          <label htmlFor="reg-confirm">Parola (tekrar)</label>
          <PasswordInput id="reg-confirm" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" invalid={mismatch || state.code === "confirm"} />
          {mismatch && <span className="field__error">Parolalar eşleşmiyor.</span>}
        </div>
        <label className="check"><input type="checkbox" checked={form.acceptTerms} onChange={set("acceptTerms")} required /> <span>Model olasılıklarının sonuç garantisi olmadığını ve MatchLens'in bahis platformu olmadığını anlıyorum. Hesap için ad, e-posta ve oturum zamanlarımın saklanmasını kabul ediyorum.</span></label>
        {state.error && <Alert tone={state.code === "setup" || state.code === "config" ? "warning" : "danger"}>{state.error}{state.code === "duplicate" && <> <NextLink href="/login" className="link">Giriş yapın</NextLink> veya <NextLink href="/forgot-password" className="link">parolanızı sıfırlayın</NextLink>.</>}</Alert>}
        <Submit busy={state.busy} busyLabel="Hesap oluşturuluyor…">Hesabı oluştur <Icon name="arrowRight" /></Submit>
      </form>
      <p className="auth-switch">Zaten hesabınız var mı? <NextLink href="/login" className="link">Giriş yapın</NextLink></p>
    </div>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState({ busy: false, error: "", done: null });
  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, error: "", done: null });
    try {
      const payload = await postJson("/api/auth/forgot-password", { email });
      setState({ busy: false, error: "", done: payload });
    } catch (error) {
      setState({ busy: false, error: error.message, done: null });
    }
  };
  return (
    <div className="auth-card">
      <span className="eyebrow">Hesap kurtarma</span>
      <h1 style={{ marginTop: 10 }}>Parolanızı mı unuttunuz?</h1>
      <p>Hesabınızın e-posta adresini girin; sıfırlama adımlarını iletelim.</p>
      {state.done ? (
        <div className="stack" style={{ marginTop: 26 }}>
          <Alert tone="success" title="Talebiniz alındı.">Bu adresle kayıtlı etkin bir hesap varsa {state.done.emailEnabled ? "60 dakika geçerli bir sıfırlama bağlantısı e-postanıza gönderildi." : "talep yöneticiye iletildi. Yönetici size 24 saat geçerli bir sıfırlama bağlantısı iletecektir."}</Alert>
          <NextLink href="/login" className="btn btn--lg btn--block"><Icon name="arrowLeft" /> Girişe dön</NextLink>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="forgot-email">E-posta</label>
            <div className="input-icon"><Icon name="mail" /><input id="forgot-email" className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="ornek@eposta.com" /></div>
          </div>
          {state.error && <Alert tone="danger">{state.error}</Alert>}
          <Submit busy={state.busy} busyLabel="Gönderiliyor…">Sıfırlama talebi gönder</Submit>
        </form>
      )}
      <p className="auth-switch">Parolanızı hatırladınız mı? <NextLink href="/login" className="link">Giriş yapın</NextLink></p>
    </div>
  );
}

export function ResetForm({ token }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState({ busy: false, error: "", code: "", done: false });
  const submit = async (event) => {
    event.preventDefault();
    if (password !== confirm) { setState({ busy: false, error: "Parolalar eşleşmiyor.", code: "confirm", done: false }); return; }
    setState({ busy: true, error: "", code: "", done: false });
    try {
      await postJson("/api/auth/reset-password", { token, password });
      setState({ busy: false, error: "", code: "", done: true });
    } catch (error) {
      setState({ busy: false, error: error.message, code: error.code || "", done: false });
    }
  };
  if (!token) {
    return (
      <div className="auth-card">
        <h1>Bağlantı eksik</h1>
        <p>Sıfırlama bağlantısı eksik veya hatalı kopyalanmış görünüyor.</p>
        <div style={{ marginTop: 24 }}><NextLink href="/forgot-password" className="btn btn--primary btn--lg btn--block">Yeni bağlantı iste</NextLink></div>
      </div>
    );
  }
  return (
    <div className="auth-card">
      <span className="eyebrow">Hesap kurtarma</span>
      <h1 style={{ marginTop: 10 }}>Yeni parola belirleyin</h1>
      <p>Parolanız değiştiğinde tüm cihazlardaki açık oturumlar kapanır.</p>
      {state.done ? (
        <div className="stack" style={{ marginTop: 26 }}>
          <Alert tone="success" title="Parolanız güncellendi.">Yeni parolanızla giriş yapabilirsiniz.</Alert>
          <NextLink href="/login" className="btn btn--primary btn--lg btn--block">Giriş yap <Icon name="arrowRight" /></NextLink>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="reset-password">Yeni parola</label>
            <PasswordInput id="reset-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" invalid={state.code === "password"} />
            <StrengthMeter password={password} />
          </div>
          <div className="field">
            <label htmlFor="reset-confirm">Yeni parola (tekrar)</label>
            <PasswordInput id="reset-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" invalid={Boolean(confirm && confirm !== password)} />
          </div>
          {state.error && <Alert tone="danger">{state.error}{state.code === "token" && <> <NextLink href="/forgot-password" className="link">Yeni bağlantı isteyin.</NextLink></>}</Alert>}
          <Submit busy={state.busy} busyLabel="Kaydediliyor…">Parolayı güncelle</Submit>
        </form>
      )}
    </div>
  );
}
