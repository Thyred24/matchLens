"use client";

import NextLink from "next/link";
import { useState } from "react";
import { Alert } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { PasswordInput, StrengthMeter } from "@/components/ui/password-input";
import { useI18n } from "@/components/i18n";
import { FREE_COMPETITION, FREE_DAILY_UNLOCKS, TRIAL_DAYS } from "@/lib/plans.mjs";

async function postJson(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(payload.error || "İşlem tamamlanamadı."); error.code = payload.code; throw error; } // shown via <Alert>, which translates server text
  return payload;
}

function Submit({ busy, children, busyLabel }) {
  return <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>{busy ? <><span className="spinner" /> {busyLabel}</> : children}</button>;
}

export function LoginForm({ next, notice }) {
  const { t } = useI18n();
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
      <span className="eyebrow">{t("auth.welcomeBack")}</span>
      <h1 style={{ marginTop: 10 }}>{t("auth.loginTitle")}</h1>
      <p>{t("auth.loginText")}</p>
      <form onSubmit={submit} noValidate>
        {notice && <Alert tone={notice.tone}>{notice.key ? t(notice.key) : notice.text}</Alert>}
        <div className="field">
          <label htmlFor="login-email">{t("auth.email")}</label>
          <div className="input-icon"><Icon name="mail" /><input id="login-email" className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required aria-invalid={state.code === "credentials" ? "true" : undefined} placeholder={t("auth.emailPlaceholder")} /></div>
        </div>
        <div className="field">
          <div className="row row--between"><label htmlFor="login-password" className="field-label">{t("auth.password")}</label><NextLink href="/forgot-password" className="link xs">{t("auth.forgotLink")}</NextLink></div>
          <PasswordInput id="login-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={state.code === "credentials"} />
        </div>
        <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> {t("auth.remember")}</label>
        {state.error && <Alert tone={state.code === "setup" || state.code === "config" ? "warning" : "danger"}>{state.error}</Alert>}
        <Submit busy={state.busy} busyLabel={t("auth.signingIn")}>{t("auth.signIn")} <Icon name="arrowRight" /></Submit>
      </form>
      <p className="auth-switch">{t("auth.noAccount")} <NextLink href={`/register${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`} className="link">{t("auth.createFree")}</NextLink></p>
    </div>
  );
}

export function RegisterForm({ next, open, plan: initialPlan = "free" }) {
  const { t, rich, price } = useI18n();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", acceptTerms: false, plan: initialPlan === "premium" ? "premium" : "free" });
  const [state, setState] = useState({ busy: false, error: "", code: "" });
  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.type === "checkbox" ? event.target.checked : event.target.value }));
  const mismatch = form.confirm && form.confirm !== form.password;
  const submit = async (event) => {
    event.preventDefault();
    if (form.password !== form.confirm) { setState({ busy: false, error: t("auth.mismatch"), code: "confirm" }); return; }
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
        <h1>{t("auth.closedTitle")}</h1>
        <p>{t("auth.closedText")}</p>
        <div style={{ marginTop: 24 }}><NextLink href="/login" className="btn btn--primary btn--lg btn--block">{t("auth.signIn")}</NextLink></div>
      </div>
    );
  }
  return (
    <div className="auth-card">
      <span className="eyebrow">{t("auth.newEyebrow", { days: TRIAL_DAYS })}</span>
      <h1 style={{ marginTop: 10 }}>{t("auth.joinTitle")}</h1>
      <p>{t("auth.joinText", { days: TRIAL_DAYS })}</p>
      <form onSubmit={submit} noValidate>
        <fieldset className="plan-choice">
          <legend>{t("auth.plan")}</legend>
          <label className={`plan-choice__opt${form.plan === "free" ? " is-on" : ""}`}>
            <input type="radio" name="plan" value="free" checked={form.plan === "free"} onChange={set("plan")} />
            <span><b>{t("auth.planFree")}</b><small>{t("auth.planFreeText", { n: FREE_DAILY_UNLOCKS, league: FREE_COMPETITION })}</small></span>
          </label>
          <label className={`plan-choice__opt${form.plan === "premium" ? " is-on" : ""}`}>
            <input type="radio" name="plan" value="premium" checked={form.plan === "premium"} onChange={set("plan")} />
            <span><b>{t("auth.planPremium", { price: t("pricing.perMonthShort", { price: price.label }) })}</b><small>{t("auth.planPremiumText")}</small></span>
          </label>
          {form.plan === "premium" && <p className="plan-choice__note">{t("auth.planPremiumNote")}</p>}
        </fieldset>
        <div className="field">
          <label htmlFor="reg-name">{t("auth.name")}</label>
          <div className="input-icon"><Icon name="user" /><input id="reg-name" className="input" autoComplete="name" value={form.name} onChange={set("name")} required minLength={2} maxLength={60} aria-invalid={state.code === "name" ? "true" : undefined} placeholder={t("auth.namePlaceholder")} /></div>
        </div>
        <div className="field">
          <label htmlFor="reg-email">{t("auth.email")}</label>
          <div className="input-icon"><Icon name="mail" /><input id="reg-email" className="input" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set("email")} required aria-invalid={["email", "duplicate"].includes(state.code) ? "true" : undefined} placeholder={t("auth.emailPlaceholder")} /></div>
        </div>
        <div className="field">
          <label htmlFor="reg-password">{t("auth.password")}</label>
          <PasswordInput id="reg-password" value={form.password} onChange={set("password")} autoComplete="new-password" invalid={state.code === "password"} describedBy="reg-strength" />
          <div id="reg-strength"><StrengthMeter password={form.password} /></div>
        </div>
        <div className="field">
          <label htmlFor="reg-confirm">{t("auth.confirm")}</label>
          <PasswordInput id="reg-confirm" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" invalid={mismatch || state.code === "confirm"} />
          {mismatch && <span className="field__error">{t("auth.mismatch")}</span>}
        </div>
        <label className="check"><input type="checkbox" checked={form.acceptTerms} onChange={set("acceptTerms")} required /> <span>{t("auth.terms")}</span></label>
        {state.error && <Alert tone={state.code === "setup" || state.code === "config" ? "warning" : "danger"}>{state.error}{state.code === "duplicate" && <> {rich("auth.duplicateHelp", { login: (x) => <NextLink href="/login" className="link">{x}</NextLink>, reset: (x) => <NextLink href="/forgot-password" className="link">{x}</NextLink> })}</>}</Alert>}
        <Submit busy={state.busy} busyLabel={t("auth.creating")}>{t("auth.createAccount")} <Icon name="arrowRight" /></Submit>
      </form>
      <p className="auth-switch">{t("auth.haveAccount")} <NextLink href="/login" className="link">{t("auth.signInLink")}</NextLink></p>
    </div>
  );
}

export function ForgotForm() {
  const { t } = useI18n();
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
      <span className="eyebrow">{t("auth.recovery")}</span>
      <h1 style={{ marginTop: 10 }}>{t("auth.forgotTitle")}</h1>
      <p>{t("auth.forgotText")}</p>
      {state.done ? (
        <div className="stack" style={{ marginTop: 26 }}>
          <Alert tone="success" title={t("auth.forgotDone")}>{state.done.emailEnabled ? t("auth.forgotMail") : t("auth.forgotAdmin")}</Alert>
          <NextLink href="/login" className="btn btn--lg btn--block"><Icon name="arrowLeft" /> {t("auth.backToLogin")}</NextLink>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="forgot-email">{t("auth.email")}</label>
            <div className="input-icon"><Icon name="mail" /><input id="forgot-email" className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder={t("auth.emailPlaceholder")} /></div>
          </div>
          {state.error && <Alert tone="danger">{state.error}</Alert>}
          <Submit busy={state.busy} busyLabel={t("common.sending")}>{t("auth.sendReset")}</Submit>
        </form>
      )}
      <p className="auth-switch">{t("auth.remembered")} <NextLink href="/login" className="link">{t("auth.signInLink")}</NextLink></p>
    </div>
  );
}

export function ResetForm({ token }) {
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState({ busy: false, error: "", code: "", done: false });
  const submit = async (event) => {
    event.preventDefault();
    if (password !== confirm) { setState({ busy: false, error: t("auth.mismatch"), code: "confirm", done: false }); return; }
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
        <h1>{t("auth.linkMissing")}</h1>
        <p>{t("auth.linkMissingText")}</p>
        <div style={{ marginTop: 24 }}><NextLink href="/forgot-password" className="btn btn--primary btn--lg btn--block">{t("auth.newLink")}</NextLink></div>
      </div>
    );
  }
  return (
    <div className="auth-card">
      <span className="eyebrow">{t("auth.recovery")}</span>
      <h1 style={{ marginTop: 10 }}>{t("auth.resetTitle")}</h1>
      <p>{t("auth.resetText")}</p>
      {state.done ? (
        <div className="stack" style={{ marginTop: 26 }}>
          <Alert tone="success" title={t("auth.resetDone")}>{t("auth.resetDoneText")}</Alert>
          <NextLink href="/login" className="btn btn--primary btn--lg btn--block">{t("auth.signIn")} <Icon name="arrowRight" /></NextLink>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="reset-password">{t("auth.newPassword")}</label>
            <PasswordInput id="reset-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" invalid={state.code === "password"} />
            <StrengthMeter password={password} />
          </div>
          <div className="field">
            <label htmlFor="reset-confirm">{t("auth.newPasswordConfirm")}</label>
            <PasswordInput id="reset-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" invalid={Boolean(confirm && confirm !== password)} />
          </div>
          {state.error && <Alert tone="danger">{state.error}{state.code === "token" && <> <NextLink href="/forgot-password" className="link">{t("auth.newLinkInline")}</NextLink></>}</Alert>}
          <Submit busy={state.busy} busyLabel={t("common.saving")}>{t("auth.updatePassword")}</Submit>
        </form>
      )}
    </div>
  );
}
